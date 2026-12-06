import { describe, expect, it, vi } from 'vitest';
import type { Miner } from '@/types';
import { toBaseHashrate } from '@/core/profitability';
import { compliantGet } from '@/services/scrapers/http';
import { scrapeVendorWithCompliance } from '@/services/scrapers/orchestrator';
import { isPathAllowedByRobots, parseRobotsTxt } from '@/services/scrapers/robotsParser';
import { matchProductTitleToMiner } from '@/services/scrapers/matcher';
import {
  evaluatePricePlausibility,
  isOfferStale48h,
} from '@/services/scrapers/plausibility';
import { buildConditionalProductJsonLd } from '@/utils/schemaOrg';
import type { OfferWithMonetization } from '@/data/uiTrustBadges';

function makeTestMiner(
  id: string,
  manufacturer: string,
  name: string,
  hashrate: number,
  hashrateUnit: string,
  cooling: Miner['cooling'] = 'Air'
): Miner {
  return {
    id,
    brand_slug: manufacturer.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name,
    manufacturer,
    algorithm: 'SHA-256',
    hashrate,
    hashrateUnit,
    hashrateBase: toBaseHashrate(hashrate, hashrateUnit) ?? undefined,
    power: 3500,
    noise: 75,
    efficiencyLabel: '15 J/TH',
    cooling,
    minableCoins: ['BTC'],
    price: 0,
    releaseDate: '2024',
    vendorLinks: [],
  };
}

const SAMPLE_CATALOG: Miner[] = [
  makeTestMiner('bitmain-antminer-s21-pro-234th', 'Bitmain', 'Bitmain Antminer S21 Pro 234TH/s', 234, 'TH/s'),
  makeTestMiner('bitmain-antminer-s21-pro-245th', 'Bitmain', 'Bitmain Antminer S21 Pro 245TH/s', 245, 'TH/s'),
  makeTestMiner('bitmain-antminer-s21e-xp-hyd-3u-860th', 'Bitmain', 'Bitmain Antminer S21e XP Hyd 3U 860TH/s', 860, 'TH/s', 'Hydro'),
  makeTestMiner('bitmain-antminer-l9-17gh', 'Bitmain', 'Bitmain Antminer L9 17GH/s', 17, 'GH/s'),
  makeTestMiner('bitmain-antminer-l7-9500mh', 'Bitmain', 'Bitmain Antminer L7 9500MH/s', 9.5, 'GH/s'),
  makeTestMiner('microbt-whatsminer-m60s-plusplus-226th', 'MicroBT', 'MicroBT WhatsMiner M60S++ 226TH/s', 226, 'TH/s'),
  makeTestMiner('microbt-whatsminer-m60s-plus-210th', 'MicroBT', 'MicroBT WhatsMiner M60S+ 210TH/s', 210, 'TH/s'),
  makeTestMiner('microbt-whatsminer-m60s-186th', 'MicroBT', 'MicroBT WhatsMiner M60S 186TH/s', 186, 'TH/s'),
  makeTestMiner('bitmain-antminer-z15-pro-840ksol', 'Bitmain', 'Bitmain Antminer Z15 Pro 840kSol/s', 840, 'kSol/s'),
  makeTestMiner('bitmain-antminer-ks5-pro-21th', 'Bitmain', 'Bitmain Antminer KS5 Pro 21TH/s', 21, 'TH/s'),
  makeTestMiner('iceriver-al0-400gh', 'IceRiver', 'IceRiver AL0 400GH/s', 400, 'GH/s'),
  makeTestMiner('goldshell-al-box-ii-720gh', 'Goldshell', 'Goldshell AL Box II 720GH/s', 720, 'GH/s'),
  makeTestMiner('canaan-avalon-nano-3-4th', 'Canaan', 'Canaan Avalon Nano 3 4TH/s', 4, 'TH/s'),
];

describe('Phase 3 — robots.txt Disallow Enforcement', () => {
  it('sends 0 HTTP requests to robots-disallowed paths in compliantGet and adapters', async () => {
    const shopifyRobots = `
User-agent: *
Disallow: /products.json
Disallow: /collections/*.json
    `.trim();
    const wooRobotsPartial = `
User-agent: CryptoMiningDealsBot
Disallow: /wp-json/
    `.trim();
    const wooRobotsFullDisallow = `
User-agent: CryptoMiningDealsBot
Disallow: /
    `.trim();

    const parsedShopify = parseRobotsTxt(shopifyRobots, 'CryptoMiningDealsBot');
    expect(
      isPathAllowedByRobots(parsedShopify, 'https://example-shop.com/products.json')
    ).toBe(false);

    const mockFetch = vi.fn(async () => new Response('{}', { status: 200 }));

    const directResult = await compliantGet({
      url: 'https://example-shop.com/products.json?limit=250',
      parsedRobots: parsedShopify,
      fetchFn: mockFetch,
      minIntervalMs: 0,
    });
    expect(directResult.allowed).toBe(false);
    expect(directResult.status).toBe(0);
    expect(mockFetch).not.toHaveBeenCalled();

    const shopifyScrape = await scrapeVendorWithCompliance(
      {
        id: 'test-shopify',
        name: 'Test Shopify',
        domain: 'example-shop.com',
        country: 'US',
        platform: 'shopify',
        status: 'listed',
        scrape_config: {},
        robots_txt_raw: shopifyRobots,
        robots_allows_paths: false,
        tos_scraping_clause: 'none',
      },
      { fetchFn: mockFetch, minIntervalMs: 0 }
    );
    expect(shopifyScrape.offers).toHaveLength(0);
    expect(mockFetch).not.toHaveBeenCalled();

    // Full disallow -> strictly 0 HTTP requests sent anywhere
    const wooScrapeBlocked = await scrapeVendorWithCompliance(
      {
        id: 'test-woo-blocked',
        name: 'Test Woo Blocked',
        domain: 'example-woo-blocked.com',
        country: 'DE',
        platform: 'woocommerce',
        status: 'listed',
        scrape_config: {},
        robots_txt_raw: wooRobotsFullDisallow,
        robots_allows_paths: false,
        tos_scraping_clause: 'none',
      },
      { fetchFn: mockFetch, minIntervalMs: 0 }
    );
    expect(wooScrapeBlocked.offers).toHaveLength(0);
    expect(mockFetch).not.toHaveBeenCalled();

    // Partial disallow (/wp-json/) -> 0 requests to /wp-json/, fallback only checks allowed paths
    const mockFetchPartial = vi.fn(
      async (_input: string | URL, _init?: RequestInit) =>
        new Response('', { status: 404 })
    );
    await scrapeVendorWithCompliance(
      {
        id: 'test-woo-partial',
        name: 'Test Woo Partial',
        domain: 'example-woo.com',
        country: 'DE',
        platform: 'woocommerce',
        status: 'listed',
        scrape_config: {},
        robots_txt_raw: wooRobotsPartial,
        robots_allows_paths: false,
        tos_scraping_clause: 'none',
      },
      { fetchFn: mockFetchPartial, minIntervalMs: 0 }
    );
    const calledUrls = mockFetchPartial.mock.calls.map((c) => String(c[0]));
    expect(calledUrls.some((u) => u.includes('/wp-json/'))).toBe(false);
  });
});

describe('Phase 3 — Deterministic Product Title Matcher', () => {
  it('accurately matches >= 12 real vendor titles including variants and rejects accessories / queues ambiguous titles', () => {
    const exactCases: Array<{ title: string; expectedMinerId: string }> = [
      {
        title: 'Bitmain Antminer S21 Pro 234TH/s Bitcoin Miner (New)',
        expectedMinerId: 'bitmain-antminer-s21-pro-234th',
      },
      {
        title: 'Antminer S21 Pro 245T SHA256 BTC ASIC Miner',
        expectedMinerId: 'bitmain-antminer-s21-pro-245th',
      },
      {
        title: 'Bitmain Antminer S21e XP Hyd 3U 860TH Hydro-Cooling BTC',
        expectedMinerId: 'bitmain-antminer-s21e-xp-hyd-3u-860th',
      },
      {
        title: 'Bitmain Antminer L9 17GH/s Litecoin Dogecoin Miner',
        expectedMinerId: 'bitmain-antminer-l9-17gh',
      },
      {
        title: 'Antminer L7 9500MH/s Scrypt Miner Brand New',
        expectedMinerId: 'bitmain-antminer-l7-9500mh',
      },
      {
        title: 'MicroBT WhatsMiner M60S++ 226TH/s Bitcoin ASIC',
        expectedMinerId: 'microbt-whatsminer-m60s-plusplus-226th',
      },
      {
        title: 'MicroBT WhatsMiner M60S+ 210TH BTC Miner',
        expectedMinerId: 'microbt-whatsminer-m60s-plus-210th',
      },
      {
        title: 'MicroBT WhatsMiner M60S 186TH/s In Stock EU',
        expectedMinerId: 'microbt-whatsminer-m60s-186th',
      },
      {
        title: 'Bitmain Antminer Z15 Pro 840kSol/s Zcash Equihash Miner',
        expectedMinerId: 'bitmain-antminer-z15-pro-840ksol',
      },
      {
        title: 'Bitmain Antminer KS5 Pro 21TH/s Kaspa Miner',
        expectedMinerId: 'bitmain-antminer-ks5-pro-21th',
      },
      {
        title: 'IceRiver AL0 400GH/s Alephium Home Miner',
        expectedMinerId: 'iceriver-al0-400gh',
      },
      {
        title: 'Goldshell AL Box II 720GH/s Blake3 Miner',
        expectedMinerId: 'goldshell-al-box-ii-720gh',
      },
      {
        title: 'Canaan Avalon Nano 3 4TH/s Heater Miner',
        expectedMinerId: 'canaan-avalon-nano-3-4th',
      },
    ];

    expect(exactCases.length).toBeGreaterThanOrEqual(12);
    for (const tc of exactCases) {
      const res = matchProductTitleToMiner(tc.title, SAMPLE_CATALOG);
      expect(res.matched, `Expected match for "${tc.title}" (${res.reason})`).toBe(true);
      expect(res.minerId).toBe(tc.expectedMinerId);
      expect(res.confidence).toBeGreaterThanOrEqual(0.85);
    }

    // Ambiguous title missing hashrate when 234TH and 245TH exist -> queued for manual review
    const ambiguous = matchProductTitleToMiner(
      'Bitmain Antminer S21 Pro In Stock',
      SAMPLE_CATALOG
    );
    expect(ambiguous.matched).toBe(false);
    expect(ambiguous.reason).toBe('ambiguous_hashrate_variant');

    // Accessories, PSUs, and pre-order deposits -> strictly excluded
    const accessoryTitles = [
      'Bitmain APW17 Power Supply PSU for Antminer S21',
      'Replacement Hashboard for Antminer S21 Pro 234TH',
      'Antminer L9 17GH Pre-order Deposit Slot',
    ];
    for (const title of accessoryTitles) {
      const excluded = matchProductTitleToMiner(title, SAMPLE_CATALOG);
      expect(excluded.matched).toBe(false);
      expect(excluded.confidence).toBe(0);
    }
  });
});

describe('Phase 3 — Plausibility Filter & 48h Expiry', () => {
  it('flags prices < 20% and > 300% of peer median and detects 48h staleness', () => {
    const peerPrices = [4000, 4200, 4400]; // median = 4200

    const below = evaluatePricePlausibility(700, peerPrices);
    expect(below.plausible).toBe(false);
    expect(below.reason).toBe('outlier_below_20pct');

    const above = evaluatePricePlausibility(14000, peerPrices);
    expect(above.plausible).toBe(false);
    expect(above.reason).toBe('outlier_above_300pct');

    const valid = evaluatePricePlausibility(4150, peerPrices);
    expect(valid.plausible).toBe(true);
    expect(valid.reason).toBe('ok');

    const noPeers = evaluatePricePlausibility(4150, []);
    expect(noPeers.plausible).toBe(true);
    expect(noPeers.reason).toBe('no_peers');

    const nowMs = Date.parse('2026-12-06T20:00:00Z');
    expect(isOfferStale48h('2026-12-06T12:00:00Z', nowMs)).toBe(false); // 8h old
    expect(isOfferStale48h('2026-12-04T19:00:00Z', nowMs)).toBe(true); // 49h old
    expect(isOfferStale48h(null, nowMs)).toBe(true);
  });
});

describe('Phase 3 — Conditional Product + AggregateOffer JSON-LD', () => {
  it('returns Product + AggregateOffer when active priced live offers exist and omits aggregateRating', () => {
    const emptyLd = buildConditionalProductJsonLd({
      name: 'Bitmain Antminer S21 Pro 234TH/s',
      brand: 'Bitmain',
      url: 'https://cryptominingdeals.com/miners/bitmain/bitmain-antminer-s21-pro-234th',
      offers: [],
    });
    expect(emptyLd).toBeNull();

    const liveOffers: OfferWithMonetization[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        vendorName: 'BitarkMiner',
        url: 'https://bitarkminer.com/products/s21-pro',
        price: 3890,
        currency: 'USD',
        in_stock: true,
        landed_cost_profile: {
          incoterm: 'EXW',
          shipping_from_country: 'HK/CN',
          vat_included: false,
        },
        condition: 'new',
        stock: 'in_stock',
        scraped_at: '2026-12-06T18:00:00Z',
        source: 'scrape',
        vendorTrust: null,
        is_affiliate: false,
      },
      {
        id: '22222222-2222-4222-8222-222222222222',
        vendorName: 'MillionMiner',
        url: 'https://millionminer.com/products/s21-pro',
        price: 4250,
        currency: 'USD',
        in_stock: true,
        landed_cost_profile: {
          incoterm: 'DDP',
          shipping_from_country: 'DE',
          vat_included: false,
        },
        condition: 'new',
        stock: 'in_stock',
        scraped_at: '2026-12-06T18:00:00Z',
        source: 'scrape',
        vendorTrust: null,
        is_affiliate: false,
      },
    ];

    const productLd = buildConditionalProductJsonLd({
      name: 'Bitmain Antminer S21 Pro 234TH/s',
      brand: 'Bitmain',
      sku: 'bitmain-antminer-s21-pro-234th',
      url: 'https://cryptominingdeals.com/miners/bitmain/bitmain-antminer-s21-pro-234th',
      offers: liveOffers,
    });

    expect(productLd).not.toBeNull();
    expect(productLd?.['@type']).toBe('Product');
    expect(productLd?.['aggregateRating']).toBeUndefined();
    expect(productLd?.offers).toEqual({
      '@type': 'AggregateOffer',
      offerCount: 2,
      lowPrice: 3890,
      highPrice: 4250,
      priceCurrency: 'USD',
    });
  });
});
