import type { APIRoute } from 'astro';

/**
 * Profit-Alerts are hidden for launch (Phase 2 Decision E8).
 */
const disabledResponse = (): Response =>
  new Response(
    JSON.stringify({
      ok: false,
      error: 'ALERTS_DISABLED',
    }),
    { status: 404, headers: { 'Content-Type': 'application/json' } }
  );

export const GET: APIRoute = async () => disabledResponse();
export const POST: APIRoute = async () => disabledResponse();
