import type { APIRoute } from 'astro';
import { createSupabaseServiceClient } from '@/lib/supabase';
import { clearCatalogCaches } from '@/lib/catalog';
import { isRoleAllowed, resolveMerchantSession } from '@/lib/merchantAuth';
import { parseAndValidateMerchantFeed } from '@/lib/merchantFeed';
import { convertOfferPriceToUsd } from '@/services/scrapers/plausibility';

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

export const POST: APIRoute = async ({ request, cookies, locals }) => {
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
      { ok: false, error: 'CLAIM_VENDOR_BEFORE_IMPORTING_FEED' },
      400
    );
  }

  let body: {
    format?: 'csv' | 'json';
    content?: string;
    feedUrl?: string;
  };
  try {
    body = (await request.json()) as {
      format?: 'csv' | 'json';
      content?: string;
      feedUrl?: string;
    };
  } catch {
    return jsonRes({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const format = body.format === 'json' ? 'json' : 'csv';
  let content = typeof body.content === 'string' ? body.content : '';
  const feedUrl = typeof body.feedUrl === 'string' ? body.feedUrl.trim() : '';

  if (!content.trim() && feedUrl) {
    if (!feedUrl.startsWith('https://') && !feedUrl.startsWith('http://')) {
      return jsonRes({ ok: false, error: 'INVALID_FEED_URL' }, 400);
    }
    try {
      const fetchRes = await fetch(feedUrl, {
        headers: { Accept: format === 'json' ? 'application/json' : 'text/csv,text/plain' },
      });
      if (!fetchRes.ok) {
        return jsonRes(
          { ok: false, error: `FEED_FETCH_HTTP_${fetchRes.status}` },
          422
        );
      }
      content = await fetchRes.text();
    } catch (err) {
      return jsonRes(
        {
          ok: false,
          error: `FEED_FETCH_FAILED: ${err instanceof Error ? err.message : String(err)}`,
        },
        422
      );
    }
  }

  if (!content.trim()) {
    return jsonRes({ ok: false, error: 'FEED_CONTENT_OR_URL_REQUIRED' }, 400);
  }

  const serviceClient = createSupabaseServiceClient(runtimeEnv);
  const [{ data: minerRows }, { data: snapRow }, { data: peerRows }] = await Promise.all([
    serviceClient.from('miners').select('id'),
    serviceClient
      .from('oracle_snapshots')
      .select('fx_rates')
      .order('fetched_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    serviceClient
      .from('vendor_offers')
      .select('miner_id, price_amount, currency')
      .eq('is_active', true)
      .neq('vendor_id', session.merchant.vendor_id),
  ]);

  const validMinerIds = new Set((minerRows ?? []).map((m) => m.id));
  const fxRates: Partial<Record<string, number>> =
    (snapRow?.fx_rates as Partial<Record<string, number>> | undefined) ?? { USD: 1 };

  const peerPricesUsdByMiner = new Map<string, number[]>();
  for (const p of peerRows ?? []) {
    const usd = convertOfferPriceToUsd(Number(p.price_amount), p.currency, fxRates);
    if (usd === null) continue;
    const list = peerPricesUsdByMiner.get(p.miner_id) ?? [];
    list.push(usd);
    peerPricesUsdByMiner.set(p.miner_id, list);
  }

  const parsed = parseAndValidateMerchantFeed({
    content,
    format,
    validMinerIds,
    peerPricesUsdByMiner,
    fxRates,
  });

  const nowIso = new Date().toISOString();
  let importedCount = 0;

  if (parsed.validRows.length > 0) {
    const rowsToUpsert = parsed.validRows.map((row) => ({
      vendor_id: session.merchant!.vendor_id!,
      miner_id: row.miner_id,
      url: row.url,
      price_amount: row.price_amount,
      currency: row.currency,
      price_basis: row.price_basis,
      condition: row.condition,
      stock: row.stock,
      incoterm: row.incoterm,
      ships_from_country: row.ships_from_country,
      batch_date: row.batch_date,
      scraped_at: nowIso,
      source: 'feed',
      is_active: true,
    }));

    // Upsert through userClient so RLS verifies user_owns_vendor(vendor_id)
    const { data: upserted, error: upsertErr } = await session.userClient
      .from('vendor_offers')
      .upsert(rowsToUpsert, { onConflict: 'vendor_id,url' })
      .select('id');

    if (upsertErr) {
      return jsonRes({ ok: false, error: upsertErr.message }, 400);
    }
    importedCount = upserted?.length ?? rowsToUpsert.length;

    await serviceClient
      .from('merchant_accounts')
      .update({
        ...(feedUrl ? { feed_url: feedUrl } : {}),
        feed_format: format,
        feed_enabled: true,
        scraping_disabled: true,
      })
      .eq('id', session.merchant.id);

    clearCatalogCaches();
  }

  return jsonRes({
    ok: true,
    totalRows: parsed.totalRows,
    importedCount,
    errorCount: parsed.rowErrors.length,
    rowErrors: parsed.rowErrors,
  });
};
