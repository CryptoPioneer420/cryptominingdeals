import { createClient } from '@supabase/supabase-js';
import type { Miner } from '@/types';
import { toBaseHashrate } from '@/core/profitability';
import { htmlAdapter } from './adapters/html';
import { shopifyAdapter } from './adapters/shopify';
import type {
  NormalizedRawOffer,
  VendorScraperAdapter,
  VendorScrapeRunOutput,
} from './adapters/types';
import { woocommerceAdapter } from './adapters/woocommerce';
import type { CompliantFetchFn } from './http';
import { matchProductTitleToMiner } from './matcher';
import {
  convertOfferPriceToUsd,
  evaluatePricePlausibility,
  OFFER_MAX_AGE_MS,
} from './plausibility';
import { parseRobotsTxt } from './robotsParser';
import type { VendorPlatform } from './vendorSeed25';

export interface ScraperEnv {
  SUPABASE_URL?: string;
  PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}

const ADAPTER_MAP: Record<VendorPlatform, VendorScraperAdapter> = {
  shopify: shopifyAdapter,
  woocommerce: woocommerceAdapter,
  html: htmlAdapter,
  unknown: htmlAdapter,
};

export interface EligibleVendorRow {
  id: string;
  name: string;
  domain: string;
  country: string | null;
  platform: VendorPlatform;
  status: string;
  scrape_config: Record<string, unknown> | null;
  robots_txt_raw: string | null;
  robots_allows_paths: boolean;
  tos_scraping_clause: string;
}

export async function scrapeVendorWithCompliance(
  vendor: EligibleVendorRow,
  opts: {
    fetchFn?: CompliantFetchFn;
    minIntervalMs?: number;
  } = {}
): Promise<VendorScrapeRunOutput> {
  const parsedRobots = parseRobotsTxt(vendor.robots_txt_raw ?? '', 'CryptoMiningDealsBot');
  const adapter = ADAPTER_MAP[vendor.platform] ?? htmlAdapter;
  const defaultCurrency =
    typeof vendor.scrape_config?.defaultCurrency === 'string'
      ? vendor.scrape_config.defaultCurrency
      : 'USD';

  return adapter.scrape({
    vendorId: vendor.id,
    domain: vendor.domain,
    country: vendor.country ?? 'unknown',
    platform: vendor.platform,
    defaultCurrency,
    scrapeConfig: vendor.scrape_config ?? {},
    parsedRobots,
    fetchFn: opts.fetchFn,
    minIntervalMs: opts.minIntervalMs ?? 2000,
  });
}

export interface ScrapeCycleSummary {
  vendorsAttempted: number;
  vendorsSucceeded: number;
  vendorsBlocked: number;
  offersFound: number;
  offersMatchedLive: number;
  offersQueued: number;
  offersExpired48h: number;
}

export async function runCompliantVendorScrapeCycle(
  env: ScraperEnv,
  opts: {
    vendorFilter?: string[];
    minIntervalMs?: number;
    fetchFn?: CompliantFetchFn;
  } = {}
): Promise<ScrapeCycleSummary> {
  const supabaseUrl = env.SUPABASE_URL || env.PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL (or PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY for scraper.'
    );
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  // 1. Load catalog miners for deterministic matching
  const { data: dbMiners, error: minerErr } = await admin
    .from('miners')
    .select('id,full_name,manufacturer,model,model_slug,algorithm,hashrate,hashrate_value,hashrate_unit,hashrate_base,power_watts,cooling');
  if (minerErr) throw new Error(`Failed loading miners: ${minerErr.message}`);

  const catalogMiners: Miner[] = (dbMiners ?? []).map((r) => {
    const val = Number(r.hashrate_value ?? r.hashrate);
    return {
      id: r.id,
      name: r.full_name,
      manufacturer: r.manufacturer,
      model_slug: r.model_slug ?? undefined,
      releaseDate: 'Unknown',
      hashrate: val,
      hashrateUnit: r.hashrate_unit,
      hashrateBase:
        typeof r.hashrate_base === 'number'
          ? Number(r.hashrate_base)
          : toBaseHashrate(val, r.hashrate_unit) ?? undefined,
      algorithm: r.algorithm,
      power: Number(r.power_watts),
      noise: 0,
      cooling:
        r.cooling === 'hydro'
          ? 'Hydro'
          : r.cooling === 'immersion'
          ? 'Immersion'
          : 'Air',
      price: 0,
      minableCoins: [],
      vendorLinks: [],
    };
  });

  // 2. Load latest FX rates from oracle_snapshots for cross-currency plausibility checks
  const { data: snapRow } = await admin
    .from('oracle_snapshots')
    .select('fx_rates')
    .order('fetched_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  const fxRates: Partial<Record<string, number>> =
    (snapRow?.fx_rates as Partial<Record<string, number>> | undefined) ?? { USD: 1 };

  // 3. Load eligible compliant vendors ONLY:
  //    status IN ('listed','verified') AND robots_allows_paths = true AND tos_scraping_clause = 'none'
  //    AND not opted out by merchant self-service (scraping_disabled / feed_enabled / manual|feed offers)
  const [{ data: vendorRows, error: vErr }, { data: selfServiceMerchants }, { data: selfServiceOfferVendors }] =
    await Promise.all([
      admin
        .from('vendors')
        .select(
          'id,name,domain,country,platform,status,scrape_config,vendor_compliance!inner(robots_txt_raw,robots_allows_paths,tos_scraping_clause)'
        )
        .in('status', ['listed', 'verified']),
      admin
        .from('merchant_accounts')
        .select('vendor_id, scraping_disabled, feed_enabled')
        .not('vendor_id', 'is', null),
      admin
        .from('vendor_offers')
        .select('vendor_id')
        .eq('is_active', true)
        .in('source', ['manual', 'feed']),
    ]);
  if (vErr) throw new Error(`Failed loading vendors: ${vErr.message}`);

  const optOutVendorIds = new Set<string>();
  for (const ma of selfServiceMerchants ?? []) {
    if (ma.vendor_id && (ma.scraping_disabled || ma.feed_enabled)) {
      optOutVendorIds.add(ma.vendor_id);
    }
  }
  for (const vo of selfServiceOfferVendors ?? []) {
    if (vo.vendor_id) optOutVendorIds.add(vo.vendor_id);
  }

  const eligibleVendors: EligibleVendorRow[] = [];
  for (const row of vendorRows ?? []) {
    if (!row.domain) continue;
    if (optOutVendorIds.has(row.id)) continue;
    const comp = Array.isArray(row.vendor_compliance)
      ? row.vendor_compliance[0]
      : row.vendor_compliance;
    if (!comp || !comp.robots_allows_paths || comp.tos_scraping_clause !== 'none') {
      continue;
    }
    if (opts.vendorFilter && opts.vendorFilter.length > 0 && !opts.vendorFilter.includes(row.id)) {
      continue;
    }
    eligibleVendors.push({
      id: row.id,
      name: row.name,
      domain: row.domain,
      country: row.country,
      platform: (row.platform as VendorPlatform) || 'html',
      status: row.status,
      scrape_config: row.scrape_config as Record<string, unknown> | null,
      robots_txt_raw: comp.robots_txt_raw,
      robots_allows_paths: comp.robots_allows_paths,
      tos_scraping_clause: comp.tos_scraping_clause,
    });
  }

  // Preload active peer prices in USD per miner for outlier plausibility checks
  const { data: existingOffers } = await admin
    .from('vendor_offers')
    .select('miner_id,vendor_id,price_amount,currency')
    .eq('is_active', true);

  const peerPricesByMiner = new Map<string, number[]>();
  for (const eo of existingOffers ?? []) {
    const usd = convertOfferPriceToUsd(Number(eo.price_amount), eo.currency, fxRates);
    if (usd === null) continue;
    const arr = peerPricesByMiner.get(eo.miner_id) ?? [];
    arr.push(usd);
    peerPricesByMiner.set(eo.miner_id, arr);
  }

  const summary: ScrapeCycleSummary = {
    vendorsAttempted: 0,
    vendorsSucceeded: 0,
    vendorsBlocked: 0,
    offersFound: 0,
    offersMatchedLive: 0,
    offersQueued: 0,
    offersExpired48h: 0,
  };

  for (const vendor of eligibleVendors) {
    summary.vendorsAttempted++;
    const startedAt = new Date().toISOString();

    const runResult = await scrapeVendorWithCompliance(vendor, {
      fetchFn: opts.fetchFn,
      minIntervalMs: opts.minIntervalMs ?? 2000,
    });

    const finishedAt = new Date().toISOString();
    summary.offersFound += runResult.offers.length;

    if (runResult.blocked) {
      summary.vendorsBlocked++;
      await admin
        .from('vendors')
        .update({ status: 'blocked', updated_at: finishedAt })
        .eq('id', vendor.id);
    } else if (!runResult.error) {
      summary.vendorsSucceeded++;
    }

    let matchedForVendor = 0;

    for (const raw of runResult.offers) {
      const match = matchProductTitleToMiner(raw.title, catalogMiners);

      if (!match.matched || !match.minerId) {
        if (match.confidence >= 0.5) {
          await queueForReview(admin, vendor.id, raw, match.minerId, match.confidence, match.reason);
          summary.offersQueued++;
        }
        continue;
      }

      const priceUsd = convertOfferPriceToUsd(raw.priceAmount, raw.currency, fxRates);
      const peers = peerPricesByMiner.get(match.minerId) ?? [];
      if (priceUsd !== null) {
        const plaus = evaluatePricePlausibility(priceUsd, peers);
        if (!plaus.plausible) {
          await queueForReview(
            admin,
            vendor.id,
            raw,
            match.minerId,
            match.confidence,
            `plausibility_${plaus.reason}`
          );
          summary.offersQueued++;
          continue;
        }
        peers.push(priceUsd);
        peerPricesByMiner.set(match.minerId, peers);
      }

      const { data: upsertedOffer, error: upsertErr } = await admin
        .from('vendor_offers')
        .upsert(
          {
            vendor_id: vendor.id,
            miner_id: match.minerId,
            url: raw.url,
            price_amount: raw.priceAmount,
            currency: raw.currency,
            price_basis: raw.priceBasis,
            condition: raw.condition,
            stock: raw.stock,
            incoterm: raw.incoterm,
            ships_from_country: raw.shipsFromCountry,
            batch_date: raw.batchDate,
            scraped_at: raw.scrapedAtIso,
            source: 'scrape',
            is_active: true,
          },
          { onConflict: 'vendor_id,url' }
        )
        .select('id')
        .single();

      if (upsertErr) {
        console.error(`[orchestrator] Failed upserting offer ${raw.url}:`, upsertErr);
        continue;
      }

      if (upsertedOffer?.id) {
        await admin.from('vendor_offer_history').insert({
          offer_id: upsertedOffer.id,
          price_amount: raw.priceAmount,
          currency: raw.currency,
          observed_at: raw.scrapedAtIso,
        });
      }

      matchedForVendor++;
      summary.offersMatchedLive++;
    }

    await admin.from('scrape_runs').insert({
      vendor_id: vendor.id,
      started_at: startedAt,
      finished_at: finishedAt,
      http_status: runResult.httpStatus || null,
      items_found: runResult.offers.length,
      items_matched: matchedForVendor,
      error: runResult.error ?? null,
    });
  }

  // 4. Expire offers older than 48h
  const cutoffIso = new Date(Date.now() - OFFER_MAX_AGE_MS).toISOString();
  const { data: expiredRows } = await admin
    .from('vendor_offers')
    .update({ is_active: false })
    .eq('is_active', true)
    .lt('scraped_at', cutoffIso)
    .select('id');
  summary.offersExpired48h = expiredRows?.length ?? 0;

  return summary;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function queueForReview(
  admin: any,
  vendorId: string,
  raw: NormalizedRawOffer,
  suggestedMinerId: string | null,
  confidence: number,
  reason: string
): Promise<void> {
  const { error } = await admin.from('offer_match_queue').upsert(
    {
      vendor_id: vendorId,
      raw_title: raw.title,
      url: raw.url,
      price_amount: raw.priceAmount,
      currency: raw.currency,
      price_basis: raw.priceBasis,
      condition: raw.condition,
      stock: raw.stock,
      incoterm: raw.incoterm,
      ships_from_country: raw.shipsFromCountry,
      suggested_miner_id: suggestedMinerId,
      confidence,
      reason,
      status: 'pending',
      scraped_at: raw.scrapedAtIso,
    },
    { onConflict: 'vendor_id,url' }
  );
  if (error) {
    console.error(`[orchestrator] Failed queueing offer ${raw.url}:`, error);
  }
}
