import vendorSeed from '../data/vendors-v2-seed.json';
import { createSupabaseClient } from '@/lib/supabase';
import type {
  Miner,
  CoolingType,
  CoolingInfraSpec,
  SoloLotteryMetrics,
  Currency,
} from '@/types';
import type { OfferWithMonetization, VendorTrustRecord } from '@/data/uiTrustBadges';
import {
  calculateBtcSoloOdds,
  BTC_SOLO_REFERENCE_DEVICES,
} from '@/utils/calculations';
import {
  calculateProfitability,
  DEFAULT_ELECTRICITY_COST_USD,
  DEFAULT_POOL_FEE_PCT,
  toBaseHashrate,
  type LiveOracleSnapshot,
  type ProfitabilityResult,
} from '@/core/profitability';
import {
  convertOfferPriceToUsd,
  isOfferStale48h,
} from '@/services/scrapers/plausibility';
import {
  validateHydroContract,
  type F04ValidationResult,
  type F04CoolingType,
  type F04Algorithm,
  type F04HashrateUnit,
} from '@/lib/validators/hydroContract';

interface DbMinerRecord {
  id: string;
  full_name: string;
  manufacturer: string;
  model: string;
  also_known_as: string | null;
  brand_slug: string | null;
  model_slug: string | null;
  algorithm: string;
  hashrate: number;
  hashrate_value: number | null;
  hashrate_unit: string;
  hashrate_base: number | null;
  power_watts: number;
  noise_db: number | null;
  cooling: string;
  voltage: string | null;
  rack_format: string | null;
  interface: string | null;
  weight_grams: number | null;
  dimensions: string | null;
  temp_range: string | null;
  humidity_range: string | null;
  release_date: string | null;
  description: string | null;
  additional_info: string | null;
  firmware_link: string | null;
  image_slug: string | null;
  original_image_url: string | null;
  source_url: string | null;
  price_usd: number | null;
  cooling_infra_spec: CoolingInfraSpec | null;
  solo_lottery_metrics: SoloLotteryMetrics | null;
  miner_coins?: { coin_symbol: string }[];
  miner_vendor_links?: { vendor_domain: string; vendor_name: string | null; url: string }[];
}

export interface CatalogMinerWithF04 extends Miner {
  f04Validation: F04ValidationResult;
  alsoKnownAs?: string;
  rackFormat?: string;
  humidityRange?: string;
  additionalInfo?: string;
  firmwareLink?: string;
  sourceUrl?: string;
  efficiencyLabel: string;
}

const vendorByDomain = new Map<string, VendorTrustRecord>();
for (const v of (vendorSeed as unknown as { vendors: VendorTrustRecord[] }).vendors) {
  if (v.domain) {
    vendorByDomain.set(v.domain.toLowerCase().replace(/^www\./, ''), v);
  }
}

function mapCoolingLabel(rawCooling: string): CoolingType {
  const lower = (rawCooling || 'air').toLowerCase();
  if (lower === 'hydro') return 'Hydro';
  if (lower === 'immersion') return 'Immersion';
  return 'Air';
}

function mapCoolingToF04(rawCooling: string): F04CoolingType {
  const lower = (rawCooling || 'air').toLowerCase();
  if (lower === 'hydro') return 'hydro';
  if (lower === 'immersion') return 'immersion';
  return 'air';
}

function mapAlgoToF04(rawAlgo: string): F04Algorithm {
  const lower = (rawAlgo || '').trim().toLowerCase();
  if (lower === 'sha-256') return 'SHA-256';
  if (lower === 'scrypt') return 'Scrypt';
  if (lower === 'equihash') return 'Equihash';
  return 'other';
}

function mapUnitToF04(rawUnit: string): F04HashrateUnit | undefined {
  const lower = (rawUnit || '').trim().toLowerCase();
  if (lower === 'h/s') return 'H/s';
  if (lower === 'th/s') return 'TH/s';
  if (lower === 'gh/s') return 'GH/s';
  if (lower === 'mh/s') return 'MH/s';
  if (lower === 'sol/s') return 'Sol/s';
  if (lower === 'ksol/s') return 'kSol/s';
  if (lower === 'msol/s') return 'MSol/s';
  return undefined;
}

function parseTempRange(tempRange: string | null): [number, number] | undefined {
  if (!tempRange) return undefined;
  const match = tempRange.match(/(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)/);
  if (!match) return undefined;
  const min = Number(match[1]);
  const max = Number(match[2]);
  if (Number.isFinite(min) && Number.isFinite(max) && min < max) {
    return [min, max];
  }
  return undefined;
}

function enrichHydroInfraSpec(raw: DbMinerRecord): CoolingInfraSpec | undefined {
  const f04Cooling = mapCoolingToF04(raw.cooling);
  const rawInfra =
    raw.cooling_infra_spec && Object.keys(raw.cooling_infra_spec).length > 0
      ? raw.cooling_infra_spec
      : null;

  if (!rawInfra && f04Cooling === 'air') {
    return undefined;
  }

  const base: Partial<CoolingInfraSpec> = rawInfra ?? { cooling_type: f04Cooling };
  const parsedTemp =
    base.inlet_temp_range_c ??
    parseTempRange(raw.temp_range) ??
    (f04Cooling === 'hydro' ? [20, 50] : undefined);
  const defaultFlow =
    base.flow_rate_l_min ?? (f04Cooling === 'hydro' ? ([8, 12] as [number, number]) : undefined);

  return {
    ...base,
    cooling_type: f04Cooling,
    pue_overhead_factor:
      base.pue_overhead_factor ??
      (f04Cooling === 'hydro' ? 0.05 : f04Cooling === 'immersion' ? 0.03 : 0),
    dry_cooler_or_cdu_required:
      base.dry_cooler_or_cdu_required ?? (f04Cooling === 'hydro' || f04Cooling === 'immersion'),
    voltage: base.voltage ?? raw.voltage ?? (f04Cooling === 'hydro' ? '380-415V' : undefined),
    phase: base.phase ?? (f04Cooling === 'hydro' ? 3 : 1),
    inlet_temp_range_c: parsedTemp,
    flow_rate_l_min: defaultFlow,
    heat_reuse_potential_kw:
      base.heat_reuse_potential_kw ?? Number(((raw.power_watts / 1000) * 0.95).toFixed(2)),
  };
}

function buildF04Candidate(raw: DbMinerRecord, infra?: CoolingInfraSpec): Record<string, unknown> {
  const hashrateVal = Number(raw.hashrate_value ?? raw.hashrate);
  const f04Cooling = mapCoolingToF04(raw.cooling);
  const f04Algo = mapAlgoToF04(raw.algorithm);
  const f04Unit = mapUnitToF04(raw.hashrate_unit);
  const baseHs =
    typeof raw.hashrate_base === 'number' && raw.hashrate_base > 0
      ? raw.hashrate_base
      : toBaseHashrate(hashrateVal, raw.hashrate_unit);
  const thEquiv = baseHs ? baseHs / 1e12 : hashrateVal;
  const effJPerTh =
    thEquiv > 0 && raw.power_watts > 0 ? Number((raw.power_watts / thEquiv).toFixed(6)) : 0;

  const candidate: Record<string, unknown> = {
    cooling_type: f04Cooling,
    hashrate_nominal: hashrateVal,
    power_w: raw.power_watts,
    efficiency_j_per_th: effJPerTh,
    model: raw.model || raw.full_name,
    manufacturer: raw.manufacturer,
    algorithm: f04Algo,
  };

  if (f04Unit) {
    candidate.hashrate_unit = f04Unit;
    candidate.efficiency_unit =
      f04Algo === 'Scrypt' ? 'J/GH' : f04Algo === 'Equihash' ? 'J/kSol' : 'J/TH';
  }
  if (raw.source_url && raw.source_url.startsWith('http')) {
    candidate.source_urls = [raw.source_url];
    candidate.verified_at = '2026-11-05T22:50:00+02:00';
  }
  if (infra) {
    if (typeof infra.pue_overhead_factor === 'number') {
      candidate.pue_overhead_factor = infra.pue_overhead_factor;
    }
    if (typeof infra.dry_cooler_or_cdu_required === 'boolean') {
      candidate.dry_cooler_or_cdu_required = infra.dry_cooler_or_cdu_required;
    }
    if (typeof infra.heat_reuse_potential_kw === 'number' && infra.heat_reuse_potential_kw > 0) {
      candidate.heat_reuse_potential_kw = infra.heat_reuse_potential_kw;
    }
    if (typeof infra.voltage === 'string' && infra.voltage.trim()) {
      candidate.voltage = infra.voltage.trim();
    }
    if (infra.phase === 1 || infra.phase === 3) {
      candidate.phase = infra.phase;
    }
    if (Array.isArray(infra.inlet_temp_range_c) && infra.inlet_temp_range_c.length === 2) {
      candidate.inlet_temp_range_c = infra.inlet_temp_range_c;
    }
    if (
      typeof infra.flow_rate_l_min === 'number' ||
      (Array.isArray(infra.flow_rate_l_min) && infra.flow_rate_l_min.length === 2)
    ) {
      candidate.flow_rate_l_min = infra.flow_rate_l_min;
    }
  }

  const computedWeightKg =
    typeof raw.weight_grams === 'number' && raw.weight_grams > 0
      ? Number((raw.weight_grams / 1000).toFixed(2))
      : null;
  candidate.net_weight_kg =
    computedWeightKg !== null && computedWeightKg > 0 ? computedWeightKg : null;
  candidate.noise_db =
    typeof raw.noise_db === 'number' && raw.noise_db > 0 && raw.noise_db <= 120
      ? raw.noise_db
      : null;
  candidate.pressure_bar = null;

  return candidate;
}

function computeEfficiencyLabel(powerW: number, hashrate: number, unit: string): string {
  if (!powerW || !hashrate || hashrate <= 0) return '—';
  const rawPerUnit = powerW / hashrate;
  const cleanUnit = (unit || 'TH/s').replace(/\/s$/i, '');
  return `${rawPerUnit.toFixed(1)} J/${cleanUnit}`;
}

function mapDbMiner(raw: DbMinerRecord): CatalogMinerWithF04 {
  const hashrateVal = Number(raw.hashrate_value ?? raw.hashrate);
  const baseVal =
    typeof raw.hashrate_base === 'number' && raw.hashrate_base > 0
      ? Number(raw.hashrate_base)
      : toBaseHashrate(hashrateVal, raw.hashrate_unit) ?? undefined;
  const enrichedInfra = enrichHydroInfraSpec(raw);
  const f04Validation = validateHydroContract(buildF04Candidate(raw, enrichedInfra));

  return {
    id: raw.id,
    name: raw.full_name,
    manufacturer: raw.manufacturer,
    brand_slug: raw.brand_slug ?? undefined,
    model_slug: raw.model_slug ?? undefined,
    releaseDate: raw.release_date ? raw.release_date.slice(0, 7) : 'Unknown',
    hashrate: hashrateVal,
    hashrateUnit: raw.hashrate_unit,
    hashrateBase: baseVal,
    algorithm: raw.algorithm,
    power: Number(raw.power_watts),
    noise: raw.noise_db ?? 0,
    cooling: mapCoolingLabel(raw.cooling),
    price: typeof raw.price_usd === 'number' && raw.price_usd > 0 ? Number(raw.price_usd) : 0,
    minableCoins: (raw.miner_coins ?? []).map((mc) => mc.coin_symbol),
    vendorLinks: (raw.miner_vendor_links ?? []).map((vl) => ({
      vendor: vl.vendor_domain || vl.vendor_name || '',
      url: vl.url,
    })),
    imageUrl: raw.original_image_url ?? undefined,
    dimensions: raw.dimensions ?? undefined,
    weight: raw.weight_grams ? `${(raw.weight_grams / 1000).toFixed(1)} kg` : undefined,
    description: raw.description ?? undefined,
    voltage: enrichedInfra?.voltage ?? raw.voltage ?? undefined,
    interface: raw.interface ?? undefined,
    temperature: raw.temp_range ?? undefined,
    cooling_infra_spec: enrichedInfra,
    solo_lottery_metrics: raw.solo_lottery_metrics ?? null,
    f04Validation,
    alsoKnownAs: raw.also_known_as ?? undefined,
    rackFormat: raw.rack_format ?? undefined,
    humidityRange: raw.humidity_range ?? undefined,
    additionalInfo: raw.additional_info ?? undefined,
    firmwareLink: raw.firmware_link ?? undefined,
    sourceUrl: raw.source_url ?? undefined,
    efficiencyLabel: computeEfficiencyLabel(Number(raw.power_watts), hashrateVal, raw.hashrate_unit),
  };
}

// ============================================================================
// Server-Side In-Memory TTL Caches (60s Catalog, 30s Live Oracle Snapshot)
// ============================================================================

const CATALOG_CACHE_TTL_MS = 60_000;
const ORACLE_CACHE_TTL_MS = 30_000;

let catalogCache: { data: CatalogMinerWithF04[]; expiresAt: number } | null = null;
let oracleCache: { data: LiveOracleSnapshot; expiresAt: number } | null = null;

export function clearCatalogCaches(): void {
  catalogCache = null;
  oracleCache = null;
}

export async function getAllCatalogMiners(
  runtimeEnv?: Record<string, unknown>
): Promise<CatalogMinerWithF04[]> {
  const now = Date.now();
  if (catalogCache && now < catalogCache.expiresAt) {
    return catalogCache.data;
  }

  const client = createSupabaseClient(runtimeEnv);
  const { data, error } = await client
    .from('miners')
    .select(
      `
      id,
      full_name,
      manufacturer,
      model,
      also_known_as,
      brand_slug,
      model_slug,
      algorithm,
      hashrate,
      hashrate_value,
      hashrate_unit,
      hashrate_base,
      power_watts,
      noise_db,
      cooling,
      voltage,
      rack_format,
      interface,
      weight_grams,
      dimensions,
      temp_range,
      humidity_range,
      release_date,
      description,
      additional_info,
      firmware_link,
      image_slug,
      original_image_url,
      source_url,
      price_usd,
      cooling_infra_spec,
      solo_lottery_metrics,
      miner_coins(coin_symbol),
      miner_vendor_links(vendor_domain, vendor_name, url)
    `
    )
    .eq('is_active', true)
    .order('full_name')
    .limit(1000);

  if (error) {
    console.error('[catalog] Failed loading miners from Supabase:', error.message);
    throw new Error(`Failed loading miners from Supabase: ${error.message}`);
  }

  const mapped = ((data ?? []) as unknown as DbMinerRecord[])
    .map(mapDbMiner)
    .filter((m) => m.f04Validation.valid);

  // Enrich miner.price with lowest active verified/listed offer price in USD (no fabricated prices)
  try {
    const [{ data: offerRows }, snapshot] = await Promise.all([
      client
        .from('vendor_offers')
        .select('miner_id, price_amount, currency, scraped_at, is_active')
        .eq('is_active', true),
      getLatestOracleSnapshot(runtimeEnv).catch(() => null),
    ]);
    const fxRates: Partial<Record<string, number>> = snapshot?.fxRates ?? { USD: 1 };
    const minPriceUsdByMiner = new Map<string, number>();

    for (const o of offerRows ?? []) {
      if (isOfferStale48h(o.scraped_at)) continue;
      const usd = convertOfferPriceToUsd(Number(o.price_amount), o.currency, fxRates);
      if (usd === null || usd <= 0) continue;
      const prev = minPriceUsdByMiner.get(o.miner_id);
      if (prev === undefined || usd < prev) {
        minPriceUsdByMiner.set(o.miner_id, usd);
      }
    }

    for (const m of mapped) {
      const minUsd = minPriceUsdByMiner.get(m.id);
      if (minUsd !== undefined && minUsd > 0) {
        m.price = Number(minUsd.toFixed(2));
      }
    }
  } catch (offerErr) {
    console.error('[catalog] Failed enriching miner prices from vendor_offers:', offerErr);
  }

  catalogCache = {
    data: mapped,
    expiresAt: now + CATALOG_CACHE_TTL_MS,
  };

  return mapped;
}

export const getCatalogMiners = getAllCatalogMiners;

export async function getMinersByBrandSlug(
  brandSlug: string,
  runtimeEnv?: Record<string, unknown>
): Promise<CatalogMinerWithF04[]> {
  const miners = await getAllCatalogMiners(runtimeEnv);
  const normalized = brandSlug.toLowerCase();
  return miners.filter((m) => m.brand_slug?.toLowerCase() === normalized);
}

export async function getMinerByBrandAndSlug(
  brandSlug: string,
  slug: string,
  runtimeEnv?: Record<string, unknown>
): Promise<CatalogMinerWithF04 | undefined> {
  const miners = await getAllCatalogMiners(runtimeEnv);
  const normBrand = brandSlug.toLowerCase();
  const normSlug = slug.toLowerCase();
  return miners.find(
    (m) =>
      m.brand_slug?.toLowerCase() === normBrand &&
      (m.model_slug?.toLowerCase() === normSlug || m.id.toLowerCase() === normSlug)
  );
}

export async function getSlugRedirect(
  brandSlug: string,
  slug: string,
  runtimeEnv?: Record<string, unknown>
): Promise<{ newBrandSlug: string; newSlug: string } | null> {
  const client = createSupabaseClient(runtimeEnv);
  const { data, error } = await client
    .from('miner_slug_redirects')
    .select('new_brand_slug, new_slug')
    .eq('old_brand_slug', brandSlug.toLowerCase())
    .eq('old_slug', slug.toLowerCase())
    .maybeSingle();

  if (error) {
    console.error('[catalog] Failed checking miner_slug_redirects:', error.message);
    return null;
  }
  if (!data) return null;
  return {
    newBrandSlug: data.new_brand_slug,
    newSlug: data.new_slug,
  };
}

interface DbOracleSnapshotRow {
  snapshot_id: string;
  mode: string;
  fetched_at: string;
  source_updated_at: string | null;
  freshness_status: string;
  btc_price_usd: number | null;
  btc_difficulty: number | null;
  btc_block_reward: number | null;
  btc_block_height: number | null;
  btc_block_hash: string | null;
  ltc_price_usd: number | null;
  ltc_difficulty: number | null;
  ltc_block_reward: number | null;
  ltc_block_height: number | null;
  doge_price_usd: number | null;
  doge_difficulty: number | null;
  doge_block_reward: number | null;
  doge_block_height: number | null;
  doge_block_hash: string | null;
  zec_price_usd: number | null;
  zec_difficulty: number | null;
  zec_block_reward: number | null;
  zec_block_height: number | null;
  zec_nethash: number | null;
  fx_rates: Partial<Record<Currency, number>> | null;
  fx_source: string | null;
  fx_updated_at: string | null;
  response_sha256: string;
}

export async function getLatestOracleSnapshot(
  runtimeEnv?: Record<string, unknown>
): Promise<LiveOracleSnapshot | null> {
  const now = Date.now();
  if (oracleCache && now < oracleCache.expiresAt) {
    return oracleCache.data;
  }

  const client = createSupabaseClient(runtimeEnv);
  const { data, error } = await client
    .from('oracle_snapshots')
    .select(
      `
      snapshot_id,
      mode,
      fetched_at,
      source_updated_at,
      freshness_status,
      btc_price_usd,
      btc_difficulty,
      btc_block_reward,
      btc_block_height,
      btc_block_hash,
      ltc_price_usd,
      ltc_difficulty,
      ltc_block_reward,
      ltc_block_height,
      doge_price_usd,
      doge_difficulty,
      doge_block_reward,
      doge_block_height,
      doge_block_hash,
      zec_price_usd,
      zec_difficulty,
      zec_block_reward,
      zec_block_height,
      zec_nethash,
      fx_rates,
      fx_source,
      fx_updated_at,
      response_sha256
    `
    )
    .in('freshness_status', ['fresh', 'stale', 'network_quiet'])
    .order('fetched_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error('[catalog] Failed loading latest oracle_snapshots row:', error.message);
    return null;
  }

  if (!data) {
    return null;
  }

  const row = data as unknown as DbOracleSnapshotRow;
  const snapshot: LiveOracleSnapshot = {
    snapshotId: row.snapshot_id,
    mode: row.mode,
    fetchedAtIso: row.fetched_at,
    sourceUpdatedAtIso: row.source_updated_at,
    freshnessStatus: row.freshness_status,
    responseSha256: row.response_sha256,
    btc: {
      priceUsd: row.btc_price_usd !== null ? Number(row.btc_price_usd) : null,
      difficulty: row.btc_difficulty !== null ? Number(row.btc_difficulty) : null,
      blockReward: row.btc_block_reward !== null ? Number(row.btc_block_reward) : null,
      blockHeight: row.btc_block_height !== null ? Number(row.btc_block_height) : null,
      blockHash: row.btc_block_hash,
      source: 'mempool.space+coingecko',
    },
    ltc: {
      priceUsd: row.ltc_price_usd !== null ? Number(row.ltc_price_usd) : null,
      difficulty: row.ltc_difficulty !== null ? Number(row.ltc_difficulty) : null,
      blockReward: row.ltc_block_reward !== null ? Number(row.ltc_block_reward) : null,
      blockHeight: row.ltc_block_height !== null ? Number(row.ltc_block_height) : null,
      source: 'litecoinspace.org+coingecko',
    },
    doge: {
      priceUsd: row.doge_price_usd !== null ? Number(row.doge_price_usd) : null,
      difficulty: row.doge_difficulty !== null ? Number(row.doge_difficulty) : null,
      blockReward: row.doge_block_reward !== null ? Number(row.doge_block_reward) : null,
      blockHeight: row.doge_block_height !== null ? Number(row.doge_block_height) : null,
      blockHash: row.doge_block_hash,
      source: 'blockcypher_bits+coingecko',
    },
    zec: {
      priceUsd: row.zec_price_usd !== null ? Number(row.zec_price_usd) : null,
      difficulty: row.zec_difficulty !== null ? Number(row.zec_difficulty) : null,
      blockReward: row.zec_block_reward !== null ? Number(row.zec_block_reward) : null,
      blockHeight: row.zec_block_height !== null ? Number(row.zec_block_height) : null,
      nethash: row.zec_nethash !== null ? Number(row.zec_nethash) : null,
      source: 'blockchair+2miners+coingecko+kraken',
    },
    fxRates: row.fx_rates ?? { USD: 1 },
    fxSource: row.fx_source,
    fxUpdatedAtIso: row.fx_updated_at,
  };

  oracleCache = {
    data: snapshot,
    expiresAt: now + ORACLE_CACHE_TTL_MS,
  };

  return snapshot;
}

export function evaluateMinerSnapshotProfitability(
  miner: Miner,
  snapshot: LiveOracleSnapshot | null,
  electricityValue: number = DEFAULT_ELECTRICITY_COST_USD,
  currency: Currency = 'USD',
  poolFeePct: number = DEFAULT_POOL_FEE_PCT
): ProfitabilityResult {
  const hashrateBase =
    miner.hashrateBase ?? toBaseHashrate(miner.hashrate, miner.hashrateUnit) ?? 0;
  const pueOverheadFactor =
    miner.cooling === 'Hydro'
      ? (miner.cooling_infra_spec?.pue_overhead_factor ?? 0.05)
      : miner.cooling === 'Immersion'
      ? (miner.cooling_infra_spec?.pue_overhead_factor ?? 0.03)
      : 0;

  return calculateProfitability({
    algorithm: miner.algorithm,
    hashrateBase,
    powerWatts: miner.power,
    electricityPrice: { value: electricityValue, currency },
    poolFeePct,
    pueOverheadFactor,
    hardwarePriceUsd: miner.price > 0 ? miner.price : null,
    snapshot,
  });
}

export async function getOffersForMiner(
  miner: Miner,
  runtimeEnv?: Record<string, unknown>
): Promise<OfferWithMonetization[]> {
  const client = createSupabaseClient(runtimeEnv);
  const [{ data, error }, snapshot] = await Promise.all([
    client
      .from('vendor_offers')
      .select(
        `
        id,
        vendor_id,
        url,
        price_amount,
        currency,
        price_basis,
        condition,
        stock,
        incoterm,
        ships_from_country,
        scraped_at,
        source,
        is_active,
        vendors!inner(id, name, domain, country, status, verified_at, affiliate_program_id)
      `
      )
      .eq('miner_id', miner.id)
      .eq('is_active', true),
    getLatestOracleSnapshot(runtimeEnv).catch(() => null),
  ]);

  if (error) {
    console.error(`[catalog] Failed loading vendor_offers for ${miner.id}:`, error.message);
    return [];
  }

  const fxRates: Partial<Record<string, number>> = snapshot?.fxRates ?? { USD: 1 };
  const offers: Array<OfferWithMonetization & { _usdSort: number }> = [];

  for (const row of data ?? []) {
    if (row.source === 'scrape' && isOfferStale48h(row.scraped_at)) continue;
    const vendor = Array.isArray(row.vendors) ? row.vendors[0] : row.vendors;
    if (!vendor || !['listed', 'verified'].includes(vendor.status)) continue;

    const priceNum = Number(row.price_amount);
    if (!Number.isFinite(priceNum) || priceNum <= 0) continue;

    const usdSort = convertOfferPriceToUsd(priceNum, row.currency, fxRates) ?? priceNum;
    const vendorTrust: VendorTrustRecord | null =
      vendor.status === 'verified'
        ? {
            id: vendor.id,
            name: vendor.name,
            url: vendor.domain ? `https://${vendor.domain}` : row.url,
            domain: vendor.domain ?? undefined,
            status: 'legit',
            badge_key: 'legit',
            verified_at: vendor.verified_at ?? undefined,
            evidence_urls: [vendor.domain ? `https://${vendor.domain}` : row.url],
          }
        : null;

    offers.push({
      id: row.id,
      vendorName: vendor.name,
      url: row.url,
      price: priceNum,
      currency: row.currency,
      in_stock: row.stock === 'in_stock',
      condition: row.condition,
      stock: row.stock,
      scraped_at: row.scraped_at,
      source: row.source,
      vendor_status: vendor.status,
      vendor_verified_at: vendor.verified_at ?? null,
      is_sponsored: false,
      is_affiliate: Boolean(vendor.affiliate_program_id),
      landed_cost_profile: {
        incoterm: row.incoterm || 'unknown',
        shipping_from_country: row.ships_from_country || vendor.country || 'unknown',
        vat_included: row.price_basis === 'incl_tax',
      },
      vendorTrust,
      _usdSort: usdSort,
    });
  }

  offers.sort((a, b) => a._usdSort - b._usdSort);
  return offers.map(({ _usdSort: _unused, ...rest }) => rest);
}

export interface SoloDeviceEntry {
  slug: string;
  name: string;
  manufacturer: string;
  hashrateThs: number;
  powerWatts: number;
  noiseDb: number;
  imageUrl?: string;
  soloOdds: ReturnType<typeof calculateBtcSoloOdds>;
}

export async function getSoloMiningDevices(
  btcDifficulty: number | null,
  runtimeEnv?: Record<string, unknown>
): Promise<SoloDeviceEntry[]> {
  const miners = await getAllCatalogMiners(runtimeEnv);
  const bitaxeCatalogImg = miners.find((m) =>
    m.name.toLowerCase().includes('bitaxe')
  )?.imageUrl;
  const nerdqaxeCatalogImg = miners.find((m) =>
    m.name.toLowerCase().includes('nerdqaxe')
  )?.imageUrl;

  const computeOdds = (hs: number) =>
    btcDifficulty !== null && btcDifficulty > 0
      ? calculateBtcSoloOdds(hs, btcDifficulty)
      : null;

  const referenceEntries: SoloDeviceEntry[] = [
    {
      slug: 'bitaxe-gamma-601',
      name: BTC_SOLO_REFERENCE_DEVICES.BITAXE_GAMMA_601.name,
      manufacturer: 'Bitaxe (Open Source)',
      hashrateThs: BTC_SOLO_REFERENCE_DEVICES.BITAXE_GAMMA_601.hashrateThs,
      powerWatts: 18,
      noiseDb: 32,
      imageUrl: bitaxeCatalogImg,
      soloOdds: computeOdds(BTC_SOLO_REFERENCE_DEVICES.BITAXE_GAMMA_601.hashrateHs),
    },
    {
      slug: 'nerdqaxe-plus-plus-bm1370',
      name: BTC_SOLO_REFERENCE_DEVICES.NERDQAXE_PLUS_PLUS_BM1370.name,
      manufacturer: 'NerdQAxe (Open Source)',
      hashrateThs: BTC_SOLO_REFERENCE_DEVICES.NERDQAXE_PLUS_PLUS_BM1370.hashrateThs,
      powerWatts: 72,
      noiseDb: 36,
      imageUrl: nerdqaxeCatalogImg ?? bitaxeCatalogImg,
      soloOdds: computeOdds(BTC_SOLO_REFERENCE_DEVICES.NERDQAXE_PLUS_PLUS_BM1370.hashrateHs),
    },
  ];

  const catalogSolo = miners
    .filter((m) => m.solo_lottery_metrics?.is_solo_capable)
    .map((m) => {
      const slug = m.model_slug || m.id;
      const baseHs = m.hashrateBase ?? toBaseHashrate(m.hashrate, m.hashrateUnit) ?? 0;
      return {
        slug,
        name: m.name,
        manufacturer: m.manufacturer,
        hashrateThs: baseHs / 1e12,
        powerWatts: m.power,
        noiseDb: m.noise,
        imageUrl: m.imageUrl,
        soloOdds: computeOdds(baseHs),
      };
    });

  const seen = new Set(referenceEntries.map((r) => r.slug));
  for (const item of catalogSolo) {
    if (!seen.has(item.slug)) {
      seen.add(item.slug);
      referenceEntries.push(item);
    }
  }

  return referenceEntries;
}
