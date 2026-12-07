import type { APIRoute } from 'astro';
import { createSupabaseServiceClient } from '@/lib/supabase';
import { clearCatalogCaches } from '@/lib/catalog';
import { assertSameOrigin } from '@/lib/security';

export const prerender = false;

interface AdminOfferActionBody {
  action?: 'approve' | 'reject';
  queueId?: string;
  minerId?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function jsonResponse(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export const POST: APIRoute = async ({ request, locals }) => {
  const csrf = assertSameOrigin(request);
  if (!csrf.ok) return jsonResponse({ ok: false, error: csrf.reason }, 403);

  if (!locals?.isAdminPreview) {
    return jsonResponse({ ok: false, error: 'FORBIDDEN' }, 403);
  }

  let body: AdminOfferActionBody;
  try {
    body = (await request.json()) as AdminOfferActionBody;
  } catch {
    return jsonResponse({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const action = body.action;
  const queueId = body.queueId?.trim() ?? '';

  if ((action !== 'approve' && action !== 'reject') || !UUID_REGEX.test(queueId)) {
    return jsonResponse({ ok: false, error: 'INVALID_PARAMETERS' }, 400);
  }

  const supabase = createSupabaseServiceClient(locals?.runtime?.env);
  const nowIso = new Date().toISOString();

  const { data: queueRow, error: fetchError } = await supabase
    .from('offer_match_queue')
    .select(
      'id, vendor_id, raw_title, url, price_amount, currency, price_basis, condition, stock, incoterm, ships_from_country, suggested_miner_id, scraped_at, status'
    )
    .eq('id', queueId)
    .maybeSingle();

  if (fetchError || !queueRow) {
    return jsonResponse({ ok: false, error: 'QUEUE_ITEM_NOT_FOUND' }, 404);
  }

  if (action === 'reject') {
    const { error: updateError } = await supabase
      .from('offer_match_queue')
      .update({ status: 'rejected', reviewed_at: nowIso })
      .eq('id', queueId);

    if (updateError) {
      return jsonResponse({ ok: false, error: 'REJECT_FAILED' }, 500);
    }

    return jsonResponse({ ok: true, action: 'reject', queueId });
  }

  const targetMinerId =
    typeof body.minerId === 'string' && body.minerId.trim().length > 0
      ? body.minerId.trim()
      : queueRow.suggested_miner_id;

  if (!targetMinerId) {
    return jsonResponse(
      { ok: false, error: 'MINER_ID_REQUIRED_FOR_APPROVAL' },
      400
    );
  }

  const { data: minerRow, error: minerLookupErr } = await supabase
    .from('miners')
    .select('id')
    .eq('id', targetMinerId)
    .maybeSingle();

  if (minerLookupErr || !minerRow) {
    return jsonResponse({ ok: false, error: 'MINER_NOT_FOUND' }, 400);
  }

  const { error: upsertOfferErr } = await supabase.from('vendor_offers').upsert(
    {
      vendor_id: queueRow.vendor_id,
      miner_id: targetMinerId,
      url: queueRow.url,
      price_amount: queueRow.price_amount,
      currency: queueRow.currency,
      price_basis: queueRow.price_basis ?? 'excl_tax',
      condition: queueRow.condition ?? 'new',
      stock: queueRow.stock ?? 'unknown',
      incoterm: queueRow.incoterm ?? 'unknown',
      ships_from_country: queueRow.ships_from_country ?? 'unknown',
      scraped_at: queueRow.scraped_at ?? nowIso,
      source: 'manual',
      is_active: true,
    },
    { onConflict: 'vendor_id,url' }
  );

  if (upsertOfferErr) {
    console.error('[api/admin/offers] Upsert failed:', upsertOfferErr.message);
    return jsonResponse({ ok: false, error: 'OFFER_UPSERT_FAILED' }, 500);
  }

  const { error: approveErr } = await supabase
    .from('offer_match_queue')
    .update({
      status: 'approved',
      suggested_miner_id: targetMinerId,
      reviewed_at: nowIso,
    })
    .eq('id', queueId);

  if (approveErr) {
    console.error('[api/admin/offers] Queue status update failed:', approveErr.message);
    return jsonResponse({ ok: false, error: 'QUEUE_UPDATE_FAILED' }, 500);
  }

  clearCatalogCaches();

  return jsonResponse({
    ok: true,
    action: 'approve',
    queueId,
    minerId: targetMinerId,
  });
};
