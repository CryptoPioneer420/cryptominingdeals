import type { APIRoute } from 'astro';
import { resolveMerchantSession } from '@/lib/merchantAuth';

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
    return jsonRes({
      ok: true,
      totalClicks: 0,
      byOfferDay: [],
    });
  }

  // Strictly uses session.userClient so RLS "Merchants read own outbound clicks" enforces isolation
  const { data: offers, error: offersErr } = await session.userClient
    .from('vendor_offers')
    .select('id, miner_id, url')
    .eq('vendor_id', session.merchant.vendor_id);

  if (offersErr) {
    return jsonRes({ ok: false, error: offersErr.message }, 400);
  }

  const offerMap = new Map<string, { miner_id: string; url: string }>();
  const offerIds = (offers ?? []).map((o) => {
    offerMap.set(o.id, { miner_id: o.miner_id, url: o.url });
    return o.id;
  });

  if (offerIds.length === 0) {
    return jsonRes({ ok: true, totalClicks: 0, byOfferDay: [] });
  }

  const { data: clicks, error: clicksErr } = await session.userClient
    .from('outbound_clicks')
    .select('offer_id, ts')
    .in('offer_id', offerIds)
    .order('ts', { ascending: false })
    .limit(5000);

  if (clicksErr) {
    return jsonRes({ ok: false, error: clicksErr.message }, 400);
  }

  const counts = new Map<string, { offerId: string; minerId: string; day: string; clicks: number }>();
  for (const row of clicks ?? []) {
    const day = new Date(row.ts).toISOString().slice(0, 10);
    const key = `${row.offer_id}:${day}`;
    const info = offerMap.get(row.offer_id);
    const existing = counts.get(key) ?? {
      offerId: row.offer_id,
      minerId: info?.miner_id ?? 'unknown',
      day,
      clicks: 0,
    };
    existing.clicks += 1;
    counts.set(key, existing);
  }

  const byOfferDay = Array.from(counts.values()).sort((a, b) =>
    b.day.localeCompare(a.day)
  );

  return jsonRes({
    ok: true,
    totalClicks: (clicks ?? []).length,
    byOfferDay,
  });
};
