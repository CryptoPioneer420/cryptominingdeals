import type { APIRoute } from 'astro';
import { generateSitemapIndexXml } from '@/utils/sitemaps';

export const GET: APIRoute = ({ site }) => {
  const origin = site?.origin ?? 'https://cryptominingdeals.com';
  const xml = generateSitemapIndexXml(origin);

  return new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    },
  });
};
