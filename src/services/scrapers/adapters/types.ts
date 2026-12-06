import type { CompliantFetchFn } from '../http';
import type { ParsedRobots } from '../robotsParser';
import type { VendorPlatform } from '../vendorSeed25';

export type OfferPriceBasis = 'excl_tax' | 'incl_tax';
export type OfferCondition = 'new' | 'used' | 'refurb';
export type OfferStockStatus = 'in_stock' | 'preorder' | 'out_of_stock' | 'unknown';

export interface NormalizedRawOffer {
  url: string;
  title: string;
  priceAmount: number;
  currency: string;
  priceBasis: OfferPriceBasis;
  condition: OfferCondition;
  stock: OfferStockStatus;
  incoterm: string;
  shipsFromCountry: string;
  batchDate: string | null;
  scrapedAtIso: string;
}

export interface VendorScrapeRunInput {
  vendorId: string;
  domain: string;
  country: string;
  platform: VendorPlatform;
  defaultCurrency: string;
  scrapeConfig?: Record<string, unknown>;
  parsedRobots: ParsedRobots;
  fetchFn?: CompliantFetchFn;
  minIntervalMs?: number;
}

export interface VendorScrapeRunOutput {
  offers: NormalizedRawOffer[];
  httpStatus: number;
  blocked: boolean;
  error?: string;
}

export interface VendorScraperAdapter {
  readonly platform: VendorPlatform;
  scrape(input: VendorScrapeRunInput): Promise<VendorScrapeRunOutput>;
}

export function inferConditionFromTitle(title: string): OfferCondition {
  const lower = title.toLowerCase();
  if (/\b(refurbished|refurb|reconditioned|renewed)\b/.test(lower)) return 'refurb';
  if (/\b(used|second[-\s]?hand|pre[-\s]?owned|gebraucht)\b/.test(lower)) return 'used';
  return 'new';
}

export function inferStockFromText(raw: string): OfferStockStatus {
  const lower = raw.toLowerCase();
  if (/\b(pre[-\s]?order|batch|upcoming|coming soon)\b/.test(lower)) return 'preorder';
  if (/\b(out of stock|sold out|unavailable|ausverkauft)\b/.test(lower)) return 'out_of_stock';
  if (/\b(in stock|ready to ship|available|auf lager)\b/.test(lower)) return 'in_stock';
  return 'unknown';
}
