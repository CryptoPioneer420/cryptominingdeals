import { compliantGet } from '../http';
import { sanitizeScrapedPrice } from '../index';
import { isPathAllowedByRobots } from '../robotsParser';
import {
  inferConditionFromTitle,
  type NormalizedRawOffer,
  type VendorScraperAdapter,
  type VendorScrapeRunInput,
  type VendorScrapeRunOutput,
} from './types';

interface ShopifyVariantJson {
  id?: number;
  title?: string;
  price?: string | number;
  available?: boolean;
}

interface ShopifyProductJson {
  id?: number;
  title?: string;
  handle?: string;
  variants?: ShopifyVariantJson[];
}

export const shopifyAdapter: VendorScraperAdapter = {
  platform: 'shopify',

  async scrape(input: VendorScrapeRunInput): Promise<VendorScrapeRunOutput> {
    const baseOrigin = `https://${input.domain}`;
    const offers: NormalizedRawOffer[] = [];
    let lastStatus = 200;
    const nowIso = new Date().toISOString();

    const queryAllowed = isPathAllowedByRobots(
      input.parsedRobots,
      '/products.json?limit=250&page=1'
    );

    const pagesToFetch = queryAllowed ? [1, 2, 3] : [1];

    for (const page of pagesToFetch) {
      const targetUrl = queryAllowed
        ? `${baseOrigin}/products.json?limit=250&page=${page}`
        : `${baseOrigin}/products.json`;

      const res = await compliantGet({
        url: targetUrl,
        parsedRobots: input.parsedRobots,
        fetchFn: input.fetchFn,
        minIntervalMs: input.minIntervalMs,
      });

      if (!res.allowed) {
        return {
          offers,
          httpStatus: res.status,
          blocked: false,
          error: res.reason ?? 'robots_disallowed',
        };
      }
      if (res.blocked) {
        return {
          offers,
          httpStatus: res.status,
          blocked: true,
          error: res.reason,
        };
      }

      lastStatus = res.status;
      if (res.status !== 200) {
        if (page === 1) {
          return {
            offers,
            httpStatus: res.status,
            blocked: false,
            error: `HTTP ${res.status} fetching Shopify /products.json`,
          };
        }
        break;
      }

      let parsed: { products?: ShopifyProductJson[] };
      try {
        parsed = JSON.parse(res.body) as { products?: ShopifyProductJson[] };
      } catch (err) {
        console.error(`[shopifyAdapter] Failed parsing JSON for ${input.domain}:`, err);
        return {
          offers,
          httpStatus: res.status,
          blocked: false,
          error: 'Invalid JSON from /products.json',
        };
      }

      const products = Array.isArray(parsed.products) ? parsed.products : [];
      if (products.length === 0) break;

      for (const prod of products) {
        if (!prod.title || !prod.handle) continue;
        const variants = Array.isArray(prod.variants) ? prod.variants : [];
        const variant = variants[0];
        const priceAmount = sanitizeScrapedPrice(variant?.price);
        if (priceAmount === null) continue;

        const variantTitle =
          variant?.title && variant.title !== 'Default Title' ? ` ${variant.title}` : '';
        const fullTitle = `${prod.title}${variantTitle}`.trim();

        const stock =
          variant?.available === true
            ? 'in_stock'
            : variant?.available === false
            ? 'out_of_stock'
            : 'unknown';

        offers.push({
          url: `${baseOrigin}/products/${prod.handle}`,
          title: fullTitle,
          priceAmount,
          currency: input.defaultCurrency,
          priceBasis: input.country === 'DE' || input.country === 'AT' || input.country === 'NL' ? 'excl_tax' : 'excl_tax',
          condition: inferConditionFromTitle(fullTitle),
          stock,
          incoterm: 'unknown',
          shipsFromCountry: input.country || 'unknown',
          batchDate: null,
          scrapedAtIso: nowIso,
        });
      }

      if (!queryAllowed || products.length < 250) break;
    }

    return {
      offers,
      httpStatus: lastStatus,
      blocked: false,
    };
  },
};
