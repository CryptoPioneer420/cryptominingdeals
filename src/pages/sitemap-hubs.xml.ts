import type { APIRoute } from 'astro';
import { generateSitemapHubsXml } from '@/utils/sitemaps';

export const GET: APIRoute = ({ site }) => {
  const origin = site?.origin ?? 'https://cryptominingdeals.com';
  const xml = generateSitemapHubsXml(origin);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
