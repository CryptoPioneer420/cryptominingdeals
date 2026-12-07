import type { APIRoute } from 'astro';
import { createSupabaseServiceClient } from '@/lib/supabase';
import { clearCatalogCaches } from '@/lib/catalog';
import { isRoleAllowed, resolveMerchantSession } from '@/lib/merchantAuth';
import { assertSameOrigin } from '@/lib/security';
import { MerchantOfferRowSchema } from '@/lib/merchantFeed';
import {
  convertOfferPriceToUsd,
  evaluatePricePlausibility,
} from '@/services/scrapers/plausibility';

export const prerender = false;

function jsonRes(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export const GET: APIRoute = async ({ request, cookies, locals }) => {
  const runtimeEnv = locals?.runtime?.env as Record<string, unknown> | undefined;
  const session = await resolveMerchantSession({ cookies, request, runtimeEnv });
  if (!session) return jsonRes({ ok: false, error: 'UNAUTHORIZED' }, 401);
  if (!session.merchant?.vendor_id) {
    return jsonRes({ ok: true, offers: [], vendorId: null });
  }

  const { data, error } = await session.userClient
    .from('vendor_offers')
    .select(
      'id, vendor_id, miner_id, url, price_amount, currency, price_basis, condition, stock, incoterm, ships_from_country, batch_date, scraped_at, source, is_active'
    )
    .eq('vendor_id', session.merchant.vendor_id)
    .order('scraped_at', { ascending: false });

  if (error) return jsonRes({ ok: false, error: error.message }, 400);
  return jsonRes({
    ok: true,
    vendorId: session.merchant.vendor_id,
    offers: data ?? [],
  });
};

export const POST: APIRoute = async ({ request, cookies, locals }) => {
  const csrf = assertSameOrigin(request);
  if (!csrf.ok) return jsonRes({ ok: false, error: csrf.reason }, 403);

  const runtimeEnv = locals?.runtime?.env as Record<string, unknown> | undefined;
  const session = await resolveMerchantSession({ cookies, request, runtimeEnv });
  if (!session) return jsonRes({ ok: false, error: 'UNAUTHORIZED' }, 401);
  if (
    !session.merchant ||
    !isRoleAllowed(session.role, ['merchant_owner', 'merchant_staff', 'admin'])
  ) {
    return jsonRes({ ok: false, error: 'FORBIDDEN' }, 403);
  }
  if (!session.merchant.vendor_id) {
    return jsonRes(
      { ok: false, error: 'CLAIM_VENDOR_BEFORE_PUBLISHING_OFFERS' },
      400
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonRes({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  if (body.action === 'deactivate') {
    const offerId = String(body.offerId ?? '').trim();
    if (!offerId) return jsonRes({ ok: false, error: 'OFFER_ID_REQUIRED' }, 400);
    // Scoped via userClient + RLS (user_owns_vendor(vendor_id))
    const { error } = await session.userClient
      .from('vendor_offers')
      .update({ is_active: false })
      .eq('id', offerId)
      .eq('vendor_id', session.merchant.vendor_id);
    if (error) return jsonRes({ ok: false, error: error.message }, 400);
    clearCatalogCaches();
    return jsonRes({ ok: true, deactivated: offerId });
  }

  const parsed = MerchantOfferRowSchema.safeParse({
    miner_id: body.miner_id,
    url: body.url,
    price_amount: body.price_amount,
    currency: typeof body.currency === 'string' ? body.currency.toUpperCase() : 'USD',
    price_basis: body.price_basis ?? 'excl_tax',
    condition: body.condition ?? 'new',
    stock: body.stock ?? 'in_stock',
    incoterm: body.incoterm ?? 'unknown',
    ships_from_country: body.ships_from_country ?? 'unknown',
    batch_date: body.batch_date || null,
  });

  if (!parsed.success) {
    return jsonRes(
      {
        ok: false,
        error: 'VALIDATION_FAILED',
        issues: parsed.error.issues,
      },
      400
    );
  }

  const offer = parsed.data;
  const serviceClient = createSupabaseServiceClient(runtimeEnv);

  const [{ data: minerRow }, { data: snapRow }, { data: peerRows }] = await Promise.all([
    serviceClient.from('miners').select('id').eq('id', offer.miner_id).maybeSingle(),
    serviceClient
      .from('oracle_snapshots')
      .select('fx_rates')
      .order('fetched_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    serviceClient
      .from('vendor_offers')
      .select('price_amount, currency')
      .eq('miner_id', offer.miner_id)
      .eq('is_active', true)
      .neq('vendor_id', session.merchant.vendor_id),
  ]);

  if (!minerRow) {
    return jsonRes({ ok: false, error: 'MINER_NOT_FOUND' }, 400);
  }

  const fxRates: Partial<Record<string, number>> =
    (snapRow?.fx_rates as Partial<Record<string, number>> | undefined) ?? { USD: 1 };
  const usdPrice = convertOfferPriceToUsd(
    offer.price_amount,
    offer.currency,
    fxRates
  );
  const peersUsd = (peerRows ?? [])
    .map((p) => convertOfferPriceToUsd(Number(p.price_amount), p.currency, fxRates))
    .filter((v): v is number => v !== null);

  if (usdPrice !== null) {
    const plaus = evaluatePricePlausibility(usdPrice, peersUsd);
    if (!plaus.plausible) {
      return jsonRes(
        {
          ok: false,
          error: 'PLAUSIBILITY_REJECTED',
          reason: plaus.reason,
          medianUsd: plaus.medianUsd,
        },
        422
      );
    }
  }

  const nowIso = new Date().toISOString();
  // Write through userClient so Postgres RLS verifies user_owns_vendor(vendor_id)
  const { data: saved, error: upsertErr } = await session.userClient
    .from('vendor_offers')
    .upsert(
      {
        vendor_id: session.merchant.vendor_id,
        miner_id: offer.miner_id,
        url: offer.url,
        price_amount: offer.price_amount,
        currency: offer.currency,
        price_basis: offer.price_basis,
        condition: offer.condition,
        stock: offer.stock,
        incoterm: offer.incoterm,
        ships_from_country: offer.ships_from_country,
        batch_date: offer.batch_date,
        scraped_at: nowIso,
        source: 'manual',
        is_active: true,
      },
      { onConflict: 'vendor_id,url' }
    )
    .select('id, miner_id, price_amount, currency, source, scraped_at')
    .single();

  if (upsertErr || !saved) {
    return jsonRes(
      { ok: false, error: upsertErr?.message ?? 'OFFER_SAVE_FAILED' },
      400
    );
  }

  // Disable automated HTML scraping once merchant publishes manual/feed offers
  await serviceClient
    .from('merchant_accounts')
    .update({ scraping_disabled: true })
    .eq('id', session.merchant.id);

  clearCatalogCaches();

  return jsonRes({ ok: true, offer: saved });
};
