import type { APIRoute } from 'astro';
import { createSupabaseServiceClient } from '@/lib/supabase';

export const prerender = false;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function extractSafeReferrerPath(refererHeader: string | null): string | null {
  if (!refererHeader) return null;
  try {
    const parsed = new URL(refererHeader);
    return parsed.pathname || null;
  } catch {
    return null;
  }
}

export const GET: APIRoute = async ({ params, request, locals }) => {
  const offerId = params.offerId?.trim() ?? '';
  if (!UUID_REGEX.test(offerId)) {
    return new Response('Offer not found', {
      status: 404,
      headers: {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const runtimeEnv = locals?.runtime?.env;
  let supabase;
  try {
    supabase = createSupabaseServiceClient(runtimeEnv);
  } catch (err) {
    console.error('[/go] Supabase service client unavailable:', err);
    return new Response('Service unavailable', {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }

  const { data: offer, error: queryError } = await supabase
    .from('vendor_offers')
    .select('id, url, is_active')
    .eq('id', offerId)
    .maybeSingle();

  if (queryError || !offer || !offer.is_active || !offer.url) {
    return new Response('Offer not found or inactive', {
      status: 404,
      headers: {
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(offer.url);
    if (targetUrl.protocol !== 'https:' && targetUrl.protocol !== 'http:') {
      return new Response('Invalid offer target', { status: 404 });
    }
  } catch {
    return new Response('Invalid offer target', { status: 404 });
  }

  const country = request.headers.get('CF-IPCountry')?.trim() || null;
  const referrerPath = extractSafeReferrerPath(request.headers.get('Referer'));

  // Privacy: strictly log offer_id, timestamp, optional CF-IPCountry, and pathname only — never IP addresses.
  const { error: clickInsertError } = await supabase.from('outbound_clicks').insert({
    offer_id: offer.id,
    ts: new Date().toISOString(),
    country,
    referrer_path: referrerPath,
  });

  if (clickInsertError) {
    console.error('[/go] Failed inserting outbound_clicks row:', clickInsertError.message);
  }

  return new Response(null, {
    status: 302,
    headers: {
      Location: targetUrl.toString(),
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
};
