import { compliantGet } from '../http';
import { sanitizeScrapedPrice } from '../index';
import {
  inferConditionFromTitle,
  inferStockFromText,
  type NormalizedRawOffer,
  type VendorScraperAdapter,
  type VendorScrapeRunInput,
  type VendorScrapeRunOutput,
} from './types';

function extractHtmlProductLinks(html: string, baseOrigin: string): string[] {
  const urls: string[] = [];
  const baseHost = new URL(baseOrigin).hostname.replace(/^www\./, '');
  const hrefRegex = /<a\b[^>]*href=["']([^"']+)["']/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null) {
    const raw = match[1].trim();
    if (!raw || raw.startsWith('#') || raw.startsWith('mailto:')) continue;
    try {
      const resolved = new URL(raw, baseOrigin);
      if (resolved.hostname.replace(/^www\./, '') !== baseHost) continue;
      if (/(product|miner|antminer|whatsminer|avalon|iceriver|goldshell|elphapex|bitaxe)/i.test(resolved.pathname)) {
        urls.push(`${resolved.origin}${resolved.pathname}`);
      }
    } catch {
      // Ignore malformed link
    }
  }
  return Array.from(new Set(urls));
}

function extractOfferFromHtmlPage(
  html: string,
  url: string,
  defaultCurrency: string,
  country: string,
  scrapedAtIso: string
): NormalizedRawOffer | null {
  // 1. Prefer Schema.org JSON-LD Product/Offer
  const ldMatches = html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
  );
  for (const m of ldMatches) {
    try {
      const parsed = JSON.parse(m[1].trim()) as unknown;
      const nodes = Array.isArray(parsed) ? parsed : [parsed];
      for (const n of nodes) {
        if (!n || typeof n !== 'object') continue;
        const rec = n as Record<string, unknown>;
        if (rec['@type'] !== 'Product') continue;
        const title = typeof rec.name === 'string' ? rec.name.trim() : '';
        const offerObj = Array.isArray(rec.offers) ? rec.offers[0] : rec.offers;
        if (!title || !offerObj || typeof offerObj !== 'object') continue;
        const oRec = offerObj as Record<string, unknown>;
        const priceAmount = sanitizeScrapedPrice(oRec.price ?? oRec.lowPrice);
        if (priceAmount === null) continue;
        const currency =
          typeof oRec.priceCurrency === 'string' && oRec.priceCurrency
            ? oRec.priceCurrency.toUpperCase()
            : defaultCurrency;
        return {
          url,
          title,
          priceAmount,
          currency,
          priceBasis: 'excl_tax',
          condition: inferConditionFromTitle(title),
          stock: inferStockFromText(String(oRec.availability ?? '')),
          incoterm: 'unknown',
          shipsFromCountry: country || 'unknown',
          batchDate: null,
          scrapedAtIso,
        };
      }
    } catch {
      // continue to meta fallback
    }
  }

  // 2. OpenGraph / product meta fallback
  const titleMatch =
    html.match(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["']/i) ||
    html.match(/<h1[^>]*>([^<]+)<\/h1>/i);
  const priceMatch = html.match(
    /<meta[^>]*(?:property|name)=["']product:price:amount["'][^>]*content=["']([^"']+)["']/i
  );
  const currMatch = html.match(
    /<meta[^>]*(?:property|name)=["']product:price:currency["'][^>]*content=["']([^"']+)["']/i
  );

  if (titleMatch?.[1] && priceMatch?.[1]) {
    const title = titleMatch[1].trim();
    const priceAmount = sanitizeScrapedPrice(priceMatch[1]);
    if (priceAmount !== null) {
      return {
        url,
        title,
        priceAmount,
        currency: (currMatch?.[1] || defaultCurrency).toUpperCase(),
        priceBasis: 'excl_tax',
        condition: inferConditionFromTitle(title),
        stock: inferStockFromText(html),
        incoterm: 'unknown',
        shipsFromCountry: country || 'unknown',
        batchDate: null,
        scrapedAtIso,
      };
    }
  }

  return null;
}

export const htmlAdapter: VendorScraperAdapter = {
  platform: 'html',

  async scrape(input: VendorScrapeRunInput): Promise<VendorScrapeRunOutput> {
    const baseOrigin = `https://${input.domain}`;
    const offers: NormalizedRawOffer[] = [];
    const nowIso = new Date().toISOString();

    const homeRes = await compliantGet({
      url: `${baseOrigin}/`,
      parsedRobots: input.parsedRobots,
      fetchFn: input.fetchFn,
      minIntervalMs: input.minIntervalMs,
      acceptHeader: 'text/html',
    });

    if (!homeRes.allowed) {
      return { offers, httpStatus: homeRes.status, blocked: false, error: homeRes.reason };
    }
    if (homeRes.blocked) {
      return { offers, httpStatus: homeRes.status, blocked: true, error: homeRes.reason };
    }
    if (homeRes.status !== 200) {
      return {
        offers,
        httpStatus: homeRes.status,
        blocked: false,
        error: `HTTP ${homeRes.status} on HTML homepage`,
      };
    }

    const configuredPaths = Array.isArray(input.scrapeConfig?.productPaths)
      ? (input.scrapeConfig.productPaths as string[]).map((p) =>
          p.startsWith('http') ? p : `${baseOrigin}${p.startsWith('/') ? '' : '/'}${p}`
        )
      : [];

    const candidateLinks = Array.from(
      new Set([...configuredPaths, ...extractHtmlProductLinks(homeRes.body, baseOrigin)])
    ).slice(0, 20);

    for (const url of candidateLinks) {
      const pageRes = await compliantGet({
        url,
        parsedRobots: input.parsedRobots,
        fetchFn: input.fetchFn,
        minIntervalMs: input.minIntervalMs,
        acceptHeader: 'text/html',
      });
      if (pageRes.blocked) {
        return { offers, httpStatus: pageRes.status, blocked: true, error: pageRes.reason };
      }
      if (!pageRes.allowed || pageRes.status !== 200) continue;

      const offer = extractOfferFromHtmlPage(
        pageRes.body,
        url,
        input.defaultCurrency,
        input.country,
        nowIso
      );
      if (offer) offers.push(offer);
    }

    return {
      offers,
      httpStatus: homeRes.status,
      blocked: false,
    };
  },
};
