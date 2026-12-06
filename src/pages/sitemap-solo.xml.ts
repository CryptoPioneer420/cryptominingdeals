import type { APIRoute } from 'astro';
import { generateSitemapSoloXml } from '@/utils/sitemaps';

export const GET: APIRoute = async ({ site, locals }) => {
  const origin = site?.origin ?? 'https://cryptominingdeals.com';
  const xml = await generateSitemapSoloXml(origin, locals?.runtime?.env);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
