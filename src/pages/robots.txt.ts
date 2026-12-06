import type { APIRoute } from 'astro';
import { PUBLIC_LIVE_PUBLISH } from '@/config/gates';
import { generateRobotsTxt } from '@/utils/sitemaps';

export const GET: APIRoute = ({ site }) => {
  const origin = site?.origin ?? 'https://cryptominingdeals.com';
  const body = generateRobotsTxt(PUBLIC_LIVE_PUBLISH, origin);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
