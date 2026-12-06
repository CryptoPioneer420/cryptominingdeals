/**
 * Read-Only ETL & Scraper Blueprints (Phase 1.5 — §7 & P1-VEND-03)
 *
 * Rules:
 * - Strictly Read-Only (no cart, checkout, or session/CF bypass actions).
 * - BT-Miners Workaround (P1-VEND-03):
 *   - robots.txt specifies `Disallow: /*?*` -> NEVER request `/wp-json/wc/store/products?page=N` or any URL with a query string (`?`).
 *   - Step 1: Parameterless `GET https://bt-miners.com/wp-json/wc/store/products` (returns 10 products, robots-compliant).
 *   - Step 2: XML Sitemap (`https://bt-miners.com/sitemap_index.xml` -> product sitemaps ~372 PDPs) without query strings.
 * - Value Hygiene:
 *   - "Price on request" or non-positive/missing prices MUST be stored as `price: null` (never `0` or `0.00`).
 *   - HTTP 401/403 or Cloudflare challenge sets feed status immediately to `'locked' | 'blocked' | 'unverified'` (never bypassed).
 *   - Every scrape run stores raw response, URL, timestamp in `Asia/Nicosia`, and SHA-256 hash.
 */

export type ScrapeFeedStatus = 'ok' | 'locked' | 'blocked' | 'unverified' | 'robots_disallowed';

export interface ScrapedOfferRecord {
  vendorDomain: string;
  productUrl: string;
  title: string;
  price: number | null; // "Price on request" -> strictly null, NEVER 0
  currency: string;
  inStock: boolean | null;
  rawPriceText?: string;
}

export interface ScrapeProvenanceEnvelope {
  url: string;
  fetchedAtAsiaNicosia: string;
  httpStatus: number;
  feedStatus: ScrapeFeedStatus;
  rawBody: string;
  responseSha256: string;
  offers: ScrapedOfferRecord[];
  notes?: string;
}

export const BT_MINERS_STORE_API_PARAMETERLESS_URL =
  'https://bt-miners.com/wp-json/wc/store/products';
export const BT_MINERS_SITEMAP_INDEX_URL = 'https://bt-miners.com/sitemap_index.xml';

export function formatAsiaNicosiaTimestamp(date: Date = new Date()): string {
  try {
    const formatter = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'Asia/Nicosia',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    return `${formatter.format(date)} Asia/Nicosia`;
  } catch (err) {
    console.error('[scrapers] Failed formatting Asia/Nicosia timestamp:', err);
    return `${date.toISOString()} Asia/Nicosia`;
  }
}

/**
 * Enforces P1-VEND-03 BT-Miners robots.txt compliance (`Disallow: /*?*`).
 * Rejects any bt-miners.com URL containing `?` (query string).
 */
export function assertBtMinersUrlRobotsCompliant(targetUrl: string): {
  compliant: boolean;
  reason?: string;
} {
  try {
    const parsed = new URL(targetUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'bt-miners.com' && (parsed.search.length > 0 || targetUrl.includes('?'))) {
      return {
        compliant: false,
        reason:
          'P1-VEND-03 violation: bt-miners.com robots.txt forbids query parameters (Disallow: /*?*). Use parameterless Store API or XML Sitemap only.',
      };
    }
    return { compliant: true };
  } catch (err) {
    console.error('[scrapers] Invalid URL in assertBtMinersUrlRobotsCompliant:', targetUrl, err);
    return { compliant: false, reason: `Invalid URL: ${targetUrl}` };
  }
}

/**
 * Normalizes raw price strings or numbers:
 * "Price on request", "POA", "Call for price", "0", "0.00", negative, or NaN -> strictly `null`.
 */
export function sanitizeScrapedPrice(rawPrice: unknown, minorUnitDivisor = 1): number | null {
  if (rawPrice === null || rawPrice === undefined) return null;

  if (typeof rawPrice === 'string') {
    const trimmed = rawPrice.trim();
    if (
      !trimmed ||
      /price\s*on\s*request|poa|contact|call|inquire|anfrage|unbekannt/i.test(trimmed)
    ) {
      return null;
    }
    const cleaned = trimmed.replace(/[^0-9.-]/g, '');
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    const adjusted = parsed / minorUnitDivisor;
    return adjusted > 0 ? adjusted : null;
  }

  if (typeof rawPrice === 'number') {
    if (!Number.isFinite(rawPrice) || rawPrice <= 0) return null;
    const adjusted = rawPrice / minorUnitDivisor;
    return adjusted > 0 ? adjusted : null;
  }

  return null;
}

/**
 * Classifies HTTP status and body for Cloudflare challenges or 401/403 storefront locks.
 * Never bypasses blocks; returns `'locked' | 'blocked' | 'unverified'`.
 */
export function classifyHttpFeedStatus(httpStatus: number, rawBody: string): ScrapeFeedStatus {
  if (httpStatus === 401) {
    return 'locked';
  }
  if (httpStatus === 403 || httpStatus === 429 || httpStatus === 503) {
    return 'blocked';
  }
  if (
    /cf-browser-verification|just a moment\.\.\.|attention required! \| cloudflare|challenge-platform/i.test(
      rawBody
    )
  ) {
    return 'blocked';
  }
  if (httpStatus < 200 || httpStatus >= 300) {
    return 'unverified';
  }
  return 'ok';
}

/**
 * Parses parameterless BT-Miners WooCommerce Store API response (10 items) and XML Sitemap URLs.
 */
export function parseBtMinersStoreApiResponse(params: {
  url: string;
  httpStatus: number;
  rawBody: string;
  responseSha256: string;
  fetchedAt?: Date;
}): ScrapeProvenanceEnvelope {
  const { url, httpStatus, rawBody, responseSha256, fetchedAt = new Date() } = params;
  const compliance = assertBtMinersUrlRobotsCompliant(url);

  if (!compliance.compliant) {
    return {
      url,
      fetchedAtAsiaNicosia: formatAsiaNicosiaTimestamp(fetchedAt),
      httpStatus: 0,
      feedStatus: 'robots_disallowed',
      rawBody: '',
      responseSha256: '',
      offers: [],
      notes: compliance.reason,
    };
  }

  const feedStatus = classifyHttpFeedStatus(httpStatus, rawBody);
  if (feedStatus !== 'ok') {
    return {
      url,
      fetchedAtAsiaNicosia: formatAsiaNicosiaTimestamp(fetchedAt),
      httpStatus,
      feedStatus,
      rawBody,
      responseSha256,
      offers: [],
      notes: `Feed returned non-OK status (${feedStatus}); not bypassed.`,
    };
  }

  try {
    const parsed = JSON.parse(rawBody);
    if (!Array.isArray(parsed)) {
      return {
        url,
        fetchedAtAsiaNicosia: formatAsiaNicosiaTimestamp(fetchedAt),
        httpStatus,
        feedStatus: 'unverified',
        rawBody,
        responseSha256,
        offers: [],
      };
    }

    const offers: ScrapedOfferRecord[] = parsed.map((item: Record<string, unknown>) => {
      const pricesObj = (item.prices ?? {}) as Record<string, unknown>;
      const minorUnit =
        typeof pricesObj.currency_minor_unit === 'number' ? pricesObj.currency_minor_unit : 2;
      const divisor = Math.pow(10, minorUnit);
      const price = sanitizeScrapedPrice(pricesObj.price, divisor);

      return {
        vendorDomain: 'bt-miners.com',
        productUrl: typeof item.permalink === 'string' ? item.permalink : url,
        title: typeof item.name === 'string' ? item.name : 'Unknown Product',
        price,
        currency: typeof pricesObj.currency_code === 'string' ? pricesObj.currency_code : 'USD',
        inStock: typeof item.is_in_stock === 'boolean' ? item.is_in_stock : null,
        rawPriceText: typeof pricesObj.price === 'string' ? pricesObj.price : undefined,
      };
    });

    return {
      url,
      fetchedAtAsiaNicosia: formatAsiaNicosiaTimestamp(fetchedAt),
      httpStatus,
      feedStatus: 'ok',
      rawBody,
      responseSha256,
      offers,
    };
  } catch (err) {
    console.error('[scrapers] Failed parsing BT-Miners Store API JSON:', err);
    return {
      url,
      fetchedAtAsiaNicosia: formatAsiaNicosiaTimestamp(fetchedAt),
      httpStatus,
      feedStatus: 'unverified',
      rawBody,
      responseSha256,
      offers: [],
    };
  }
}

/**
 * Extracts query-free product URLs from an XML Sitemap (P1-VEND-03 BT-Miners / MillionMiner).
 */
export function extractCompliantSitemapUrls(xmlBody: string, vendorDomain = 'bt-miners.com'): string[] {
  const locMatches = Array.from(xmlBody.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi));
  const urls: string[] = [];

  for (const match of locMatches) {
    const candidate = match[1]?.trim();
    if (!candidate) continue;
    if (vendorDomain === 'bt-miners.com') {
      const check = assertBtMinersUrlRobotsCompliant(candidate);
      if (!check.compliant) continue;
    } else if (candidate.includes('?')) {
      continue;
    }
    urls.push(candidate);
  }

  return urls;
}
