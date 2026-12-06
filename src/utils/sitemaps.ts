import {
  getAllCatalogMiners,
  getLatestOracleSnapshot,
  getSoloMiningDevices,
  evaluateMinerSnapshotProfitability,
} from '@/lib/catalog';
import { isAlgorithmProfitLaneEnabled } from '@/config/gates';
import {
  DEFAULT_ELECTRICITY_COST_USD,
  DEFAULT_POOL_FEE_PCT,
} from '@/core/profitability';

const DEFAULT_ORIGIN = 'https://cryptominingdeals.com';

function normalizeOrigin(siteOrigin?: string): string {
  const raw = (siteOrigin || DEFAULT_ORIGIN).trim();
  return raw.endsWith('/') ? raw.slice(0, -1) : raw;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function generateRobotsTxt(
  isLivePublish: boolean,
  siteOrigin = DEFAULT_ORIGIN
): string {
  if (!isLivePublish) {
    return ['User-agent: *', 'Disallow: /', ''].join('\n');
  }

  const origin = normalizeOrigin(siteOrigin);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin/',
    'Disallow: /merchant/',
    'Disallow: /go/',
    'Disallow: /api/',
    'Disallow: /*?sort=',
    'Disallow: /*?admin_preview=',
    '',
    `Sitemap: ${origin}/sitemap-index.xml`,
    '',
  ].join('\n');
}

export function generateSitemapIndexXml(siteOrigin = DEFAULT_ORIGIN): string {
  const origin = normalizeOrigin(siteOrigin);
  const sitemaps = [
    `${origin}/sitemap-hubs.xml`,
    `${origin}/sitemap-models.xml`,
    `${origin}/sitemap-solo.xml`,
  ];

  const entries = sitemaps
    .map(
      (loc) =>
        `  <sitemap>\n    <loc>${escapeXml(loc)}</loc>\n  </sitemap>`
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    '</sitemapindex>',
    '',
  ].join('\n');
}

function renderBilingualUrlPair(
  origin: string,
  enPath: string,
  priority = '0.8',
  changefreq = 'daily',
  customDePath?: string
): string {
  const cleanEnPath = enPath.startsWith('/') ? enPath : `/${enPath}`;
  const dePath = customDePath
    ? customDePath.startsWith('/')
      ? customDePath
      : `/${customDePath}`
    : cleanEnPath === '/'
    ? '/de'
    : `/de${cleanEnPath}`;
  const enUrl = `${origin}${cleanEnPath}`;
  const deUrl = `${origin}${dePath}`;

  const renderNode = (locUrl: string) =>
    [
      '  <url>',
      `    <loc>${escapeXml(locUrl)}</loc>`,
      `    <xhtml:link rel="alternate" hreflang="en" href="${escapeXml(enUrl)}" />`,
      `    <xhtml:link rel="alternate" hreflang="de" href="${escapeXml(deUrl)}" />`,
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${escapeXml(enUrl)}" />`,
      `    <changefreq>${changefreq}</changefreq>`,
      `    <priority>${priority}</priority>`,
      '  </url>',
    ].join('\n');

  return `${renderNode(enUrl)}\n${renderNode(deUrl)}`;
}

export async function generateSitemapHubsXml(
  siteOrigin = DEFAULT_ORIGIN,
  runtimeEnv?: Record<string, unknown>
): Promise<string> {
  const origin = normalizeOrigin(siteOrigin);
  const miners = await getAllCatalogMiners(runtimeEnv);

  const brandSlugs = Array.from(
    new Set(
      miners
        .map((m) => m.brand_slug?.trim().toLowerCase())
        .filter((b): b is string => Boolean(b))
    )
  ).sort();

  const blocks: string[] = [
    renderBilingualUrlPair(origin, '/', '1.0', 'hourly'),
    renderBilingualUrlPair(origin, '/investment-calculator', '0.9', 'daily'),
    renderBilingualUrlPair(origin, '/hosting', '0.9', 'daily'),
    renderBilingualUrlPair(origin, '/solo-mining', '0.9', 'daily'),
    renderBilingualUrlPair(origin, '/zcash-mining', '0.9', 'daily'),
    renderBilingualUrlPair(origin, '/imprint', '0.5', 'monthly', '/de/impressum'),
    renderBilingualUrlPair(origin, '/privacy', '0.5', 'monthly', '/de/datenschutz'),
    renderBilingualUrlPair(
      origin,
      '/affiliate-disclosure',
      '0.5',
      'monthly',
      '/de/affiliate-offenlegung'
    ),
    renderBilingualUrlPair(origin, '/methodology', '0.6', 'monthly', '/de/methodik'),
    renderBilingualUrlPair(origin, '/bot', '0.5', 'monthly', '/de/bot'),
  ];

  for (const brand of brandSlugs) {
    blocks.push(renderBilingualUrlPair(origin, `/miners/${brand}`, '0.8', 'daily'));
  }

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    blocks.join('\n'),
    '</urlset>',
    '',
  ].join('\n');
}

export async function generateSitemapModelsXml(
  siteOrigin = DEFAULT_ORIGIN,
  runtimeEnv?: Record<string, unknown>
): Promise<string> {
  const origin = normalizeOrigin(siteOrigin);
  const [miners, oracleSnapshot] = await Promise.all([
    getAllCatalogMiners(runtimeEnv),
    getLatestOracleSnapshot(runtimeEnv),
  ]);

  // Scope b (Phase 4): Only index models in sitemap that have both a valid datasheet
  // AND an active calculator result (models without vendor offers remain included without Product JSON-LD).
  const indexableMiners = miners.filter((miner) => {
    const hasDatasheet =
      typeof miner.hashrate === 'number' &&
      Number.isFinite(miner.hashrate) &&
      miner.hashrate > 0 &&
      typeof miner.power === 'number' &&
      Number.isFinite(miner.power) &&
      miner.power > 0 &&
      Boolean(miner.algorithm?.trim());
    if (!hasDatasheet) return false;
    if (!isAlgorithmProfitLaneEnabled(miner.algorithm)) return false;
    if (!oracleSnapshot) return true;
    const evalResult = evaluateMinerSnapshotProfitability(
      miner,
      oracleSnapshot,
      DEFAULT_ELECTRICITY_COST_USD,
      'USD',
      DEFAULT_POOL_FEE_PCT
    );
    return evalResult.status === 'ok';
  });

  const blocks = indexableMiners.map((miner) => {
    const brand = (miner.brand_slug || 'unknown').toLowerCase();
    const slug = (miner.model_slug || miner.id).toLowerCase();
    return renderBilingualUrlPair(origin, `/miners/${brand}/${slug}`, '0.8', 'daily');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    blocks.join('\n'),
    '</urlset>',
    '',
  ].join('\n');
}

export async function generateSitemapSoloXml(
  siteOrigin = DEFAULT_ORIGIN,
  runtimeEnv?: Record<string, unknown>
): Promise<string> {
  const origin = normalizeOrigin(siteOrigin);
  const snapshot = await getLatestOracleSnapshot(runtimeEnv);
  const soloDevices = await getSoloMiningDevices(snapshot?.btc.difficulty ?? null, runtimeEnv);

  const blocks = soloDevices.map((device) =>
    renderBilingualUrlPair(origin, `/solo-mining/${device.slug}`, '0.8', 'daily')
  );

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    blocks.join('\n'),
    '</urlset>',
    '',
  ].join('\n');
}
