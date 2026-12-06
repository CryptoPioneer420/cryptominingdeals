import type { APIRoute } from 'astro';
import { generateSitemapSoloXml } from '@/utils/sitemaps';

export const GET: APIRoute = ({ site }) => {
  const origin = site?.origin ?? 'https://cryptominingdeals.com';
  const xml = generateSitemapSoloXml(origin);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
