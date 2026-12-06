import { compliantGet } from '../http';
import {
  BT_MINERS_SITEMAP_INDEX_URL,
  BT_MINERS_STORE_API_PARAMETERLESS_URL,
  sanitizeScrapedPrice,
} from '../index';
import { isPathAllowedByRobots } from '../robotsParser';
import {
  inferConditionFromTitle,
  inferStockFromText,
  type NormalizedRawOffer,
  type VendorScraperAdapter,
  type VendorScrapeRunInput,
  type VendorScrapeRunOutput,
} from './types';

interface WooStoreProductJson {
  name?: string;
  permalink?: string;
  is_in_stock?: boolean;
  is_on_backorder?: boolean;
  prices?: {
    price?: string | number;
    regular_price?: string | number;
    currency_code?: string;
    currency_minor_unit?: number;
  };
}

function parseJsonLdOfferFromHtml(
  html: string,
  pageUrl: string,
  defaultCurrency: string,
  shipsFromCountry: string,
  scrapedAtIso: string
): NormalizedRawOffer | null {
  const ldMatches = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );

  for (const m of ldMatches) {
    try {
      const rawJson = JSON.parse(m[1].trim()) as unknown;
      const nodes = Array.isArray(rawJson)
        ? rawJson
        : typeof rawJson === 'object' && rawJson !== null && '@graph' in rawJson && Array.isArray((rawJson as { '@graph': unknown[] })['@graph'])
        ? (rawJson as { '@graph': unknown[] })['@graph']
        : [rawJson];

      for (const node of nodes) {
        if (!node || typeof node !== 'object') continue;
        const record = node as Record<string, unknown>;
        if (record['@type'] !== 'Product') continue;
        const title = typeof record.name === 'string' ? record.name.trim() : '';
        if (!title) continue;

        const rawOffers = record.offers;
        const offerObj = Array.isArray(rawOffers) ? rawOffers[0] : rawOffers;
        if (!offerObj || typeof offerObj !== 'object') continue;
        const oRec = offerObj as Record<string, unknown>;
        const priceAmount = sanitizeScrapedPrice(oRec.price ?? oRec.lowPrice);
        if (priceAmount === null) continue;

        const currency =
          typeof oRec.priceCurrency === 'string' && oRec.priceCurrency
            ? oRec.priceCurrency.toUpperCase()
            : defaultCurrency;
        const availStr = typeof oRec.availability === 'string' ? oRec.availability : '';
        const stock = /InStock/i.test(availStr)
          ? 'in_stock'
          : /PreOrder/i.test(availStr)
          ? 'preorder'
          : /OutOfStock/i.test(availStr)
          ? 'out_of_stock'
          : inferStockFromText(html);

        return {
          url: pageUrl,
          title,
          priceAmount,
          currency,
          priceBasis: 'excl_tax',
          condition: inferConditionFromTitle(title),
          stock,
          incoterm: 'unknown',
          shipsFromCountry: shipsFromCountry || 'unknown',
          batchDate: null,
          scrapedAtIso,
        };
      }
    } catch {
      // Skip malformed JSON-LD blocks
    }
  }
  return null;
}

export const woocommerceAdapter: VendorScraperAdapter = {
  platform: 'woocommerce',

  async scrape(input: VendorScrapeRunInput): Promise<VendorScrapeRunOutput> {
    const baseOrigin = `https://${input.domain}`;
    const offers: NormalizedRawOffer[] = [];
    const seenUrls = new Set<string>();
    const nowIso = new Date().toISOString();
    let lastStatus = 200;

    const queryAllowed = isPathAllowedByRobots(
      input.parsedRobots,
      '/wp-json/wc/store/v1/products?per_page=100&page=1'
    );

    // 1. Try WooCommerce Store API (parameterless if query strings disallowed, e.g. bt-miners.com P1-VEND-03)
    const storeEndpoints = queryAllowed
      ? [
          `${baseOrigin}/wp-json/wc/store/v1/products?per_page=100&page=1`,
          `${baseOrigin}/wp-json/wc/store/v1/products?per_page=100&page=2`,
        ]
      : [
          `${baseOrigin}/wp-json/wc/store/v1/products`,
          input.domain.includes('bt-miners.com')
            ? BT_MINERS_STORE_API_PARAMETERLESS_URL
            : `${baseOrigin}/wp-json/wc/store/products`,
        ];

    for (const endpointUrl of storeEndpoints) {
      const res = await compliantGet({
        url: endpointUrl,
        parsedRobots: input.parsedRobots,
        fetchFn: input.fetchFn,
        minIntervalMs: input.minIntervalMs,
      });

      if (!res.allowed) {
        if (offers.length === 0 && endpointUrl === storeEndpoints[0]) {
          continue;
        }
        break;
      }
      if (res.blocked) {
        return { offers, httpStatus: res.status, blocked: true, error: res.reason };
      }

      lastStatus = res.status;
      if (res.status !== 200 || !res.body.trim().startsWith('[')) {
        continue;
      }

      try {
        const items = JSON.parse(res.body) as WooStoreProductJson[];
        for (const item of items) {
          if (!item.name || !item.permalink) continue;
          const minorUnit = item.prices?.currency_minor_unit ?? 2;
          const divisor = Math.pow(10, minorUnit);
          const priceAmount = sanitizeScrapedPrice(
            item.prices?.price ?? item.prices?.regular_price,
            divisor
          );
          if (priceAmount === null) continue;

          if (seenUrls.has(item.permalink)) continue;
          seenUrls.add(item.permalink);

          const stock = item.is_on_backorder
            ? 'preorder'
            : item.is_in_stock === true
            ? 'in_stock'
            : item.is_in_stock === false
            ? 'out_of_stock'
            : 'unknown';

          offers.push({
            url: item.permalink,
            title: item.name.trim(),
            priceAmount,
            currency: item.prices?.currency_code?.toUpperCase() || input.defaultCurrency,
            priceBasis: 'excl_tax',
            condition: inferConditionFromTitle(item.name),
            stock,
            incoterm: 'unknown',
            shipsFromCountry: input.country || 'unknown',
            batchDate: null,
            scrapedAtIso: nowIso,
          });
        }
      } catch (err) {
        console.error(`[woocommerceAdapter] JSON parse error for ${endpointUrl}:`, err);
      }
    }

    // 2. If parameterless Store API returned limited items or failed, crawl XML product sitemaps (no query strings)
    if (offers.length < 15) {
      const sitemapIndexUrl = input.domain.includes('bt-miners.com')
        ? BT_MINERS_SITEMAP_INDEX_URL
        : `${baseOrigin}/sitemap_index.xml`;

      const idxRes = await compliantGet({
        url: sitemapIndexUrl,
        parsedRobots: input.parsedRobots,
        fetchFn: input.fetchFn,
        minIntervalMs: input.minIntervalMs,
        acceptHeader: 'application/xml,text/xml;q=0.9,*/*;q=0.8',
      });

      if (idxRes.blocked) {
        return { offers, httpStatus: idxRes.status, blocked: true, error: idxRes.reason };
      }

      if (idxRes.allowed && idxRes.status === 200) {
        const sitemapLocs = Array.from(idxRes.body.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/gi))
          .map((m) => m[1].trim())
          .filter((u) => /product-sitemap/i.test(u))
          .slice(0, 2);

        const productUrls: string[] = [];
        for (const smUrl of sitemapLocs) {
          const smRes = await compliantGet({
            url: smUrl,
            parsedRobots: input.parsedRobots,
            fetchFn: input.fetchFn,
            minIntervalMs: input.minIntervalMs,
            acceptHeader: 'application/xml,text/xml;q=0.9,*/*;q=0.8',
          });
          if (smRes.blocked) {
            return { offers, httpStatus: smRes.status, blocked: true, error: smRes.reason };
          }
          if (smRes.allowed && smRes.status === 200) {
            for (const m of smRes.body.matchAll(/<loc>(https?:\/\/[^<]+)<\/loc>/gi)) {
              const pUrl = m[1].trim();
              if (!seenUrls.has(pUrl) && /(antminer|whatsminer|avalon|iceriver|goldshell|elphapex|jasminer|bitaxe)/i.test(pUrl)) {
                productUrls.push(pUrl);
              }
            }
          }
        }

        for (const pdpUrl of productUrls.slice(0, 25)) {
          const pdpRes = await compliantGet({
            url: pdpUrl,
            parsedRobots: input.parsedRobots,
            fetchFn: input.fetchFn,
            minIntervalMs: input.minIntervalMs,
            acceptHeader: 'text/html',
          });
          if (pdpRes.blocked) {
            return { offers, httpStatus: pdpRes.status, blocked: true, error: pdpRes.reason };
          }
          if (pdpRes.allowed && pdpRes.status === 200) {
            const parsedOffer = parseJsonLdOfferFromHtml(
              pdpRes.body,
              pdpUrl,
              input.defaultCurrency,
              input.country,
              nowIso
            );
            if (parsedOffer) {
              seenUrls.add(pdpUrl);
              offers.push(parsedOffer);
            }
          }
        }
      }
    }

    return {
      offers,
      httpStatus: lastStatus,
      blocked: false,
    };
  },
};
