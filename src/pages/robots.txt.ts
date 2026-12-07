import type { APIRoute } from 'astro';
import { isProductionRelease } from '@/config/gates';
import { generateRobotsTxt } from '@/utils/sitemaps';

export const GET: APIRoute = ({ site, locals }) => {
  const origin = site?.origin ?? 'https://cryptominingdeals.com';
  const runtimeEnv = locals?.runtime?.env as Record<string, unknown> | undefined;
  const body = generateRobotsTxt(isProductionRelease(runtimeEnv), origin);

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
    },
  });
};
