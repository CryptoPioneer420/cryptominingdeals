import rawCatalog from '../../scripts/normalized-data-v2.json';
import vendorSeed from '../data/vendors-v2-seed.json';
import latestOracleSnapshotJson from '../data/latest-oracle-snapshot.json';
import type {
  Miner,
  CoolingType,
  CoolingInfraSpec,
  SoloLotteryMetrics,
} from '@/types';
import type { OfferWithMonetization, VendorTrustRecord } from '@/data/uiTrustBadges';
import {
  BTC_SOLO_REFERENCE_DIFFICULTY,
  BTC_SOLO_REFERENCE_DEVICES,
  calculateBtcSoloOdds,
  calculatePhase1Profitability,
  normalizeHashrateToHs,
  type Phase1ProfitabilityResult,
} from '@/utils/calculations';
import type { OracleQualityStatus } from '@/services/oracles';
import {
  validateHydroContract,
  type F04ValidationResult,
  type F04CoolingType,
  type F04Algorithm,
  type F04HashrateUnit,
} from '@/lib/validators/hydroContract';

interface RawMinerRecord {
  id: string;
  full_name: string;
  manufacturer: string;
  model?: string;
  also_known_as?: string | null;
  brand_slug: string;
  model_slug: string;
  algorithm: string;
  hashrate: number;
  hashrate_unit: string;
  power_watts: number;
  noise_db: number | null;
  cooling: string;
  voltage: string | null;
  rack_format?: string | null;
  interface: string | null;
  weight_grams: number | null;
  dimensions: string | null;
  temp_range: string | null;
  humidity_range?: string | null;
  release_date: string | null;
  description: string | null;
  additional_info?: string | null;
  firmware_link?: string | null;
  image_slug?: string | null;
  original_image_url: string | null;
  source_url?: string | null;
  minable_coins: string[];
  vendor_links: { domain: string; url: string }[];
  cooling_infra_spec?: CoolingInfraSpec | null;
  solo_lottery_metrics?: SoloLotteryMetrics | null;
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
  return 'other';
}

function mapUnitToF04(rawUnit: string): F04HashrateUnit | undefined {
  const lower = (rawUnit || '').trim().toLowerCase();
  if (lower === 'h/s') return 'H/s';
  if (lower === 'th/s') return 'TH/s';
  if (lower === 'gh/s') return 'GH/s';
  if (lower === 'mh/s') return 'MH/s';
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

function enrichHydroInfraSpec(raw: RawMinerRecord): CoolingInfraSpec | undefined {
  const f04Cooling = mapCoolingToF04(raw.cooling);
  if (!raw.cooling_infra_spec && f04Cooling === 'air') {
    return undefined;
  }

  const base: Partial<CoolingInfraSpec> = raw.cooling_infra_spec ?? { cooling_type: f04Cooling };
  const parsedTemp = base.inlet_temp_range_c ?? parseTempRange(raw.temp_range) ?? (f04Cooling === 'hydro' ? [20, 50] : undefined);
  const defaultFlow =
    base.flow_rate_l_min ?? (f04Cooling === 'hydro' ? ([8, 12] as [number, number]) : undefined);

  return {
    ...base,
    cooling_type: f04Cooling,
    pue_overhead_factor:
      base.pue_overhead_factor ?? (f04Cooling === 'hydro' ? 0.05 : f04Cooling === 'immersion' ? 0.03 : 0),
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

function buildF04Candidate(raw: RawMinerRecord, infra?: CoolingInfraSpec): Record<string, unknown> {
  const f04Cooling = mapCoolingToF04(raw.cooling);
  const f04Algo = mapAlgoToF04(raw.algorithm);
  const f04Unit = mapUnitToF04(raw.hashrate_unit);
  const hs = normalizeHashrateToHs(raw.hashrate, raw.hashrate_unit);
  const thEquiv = hs ? hs / 1e12 : raw.hashrate;
  const effJPerTh =
    thEquiv > 0 && raw.power_watts > 0 ? Number((raw.power_watts / thEquiv).toFixed(6)) : 0;

  const candidate: Record<string, unknown> = {
    cooling_type: f04Cooling,
    hashrate_nominal: raw.hashrate,
    power_w: raw.power_watts,
    efficiency_j_per_th: effJPerTh,
    model: raw.model || raw.full_name,
    manufacturer: raw.manufacturer,
    algorithm: f04Algo,
  };

  if (f04Unit) {
    candidate.hashrate_unit = f04Unit;
    candidate.efficiency_unit = f04Algo === 'Scrypt' ? 'J/GH' : 'J/TH';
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

function mapRawMiner(raw: RawMinerRecord): CatalogMinerWithF04 {
  const enrichedInfra = enrichHydroInfraSpec(raw);
  const f04Validation = validateHydroContract(buildF04Candidate(raw, enrichedInfra));

  return {
    id: raw.id,
    name: raw.full_name,
    manufacturer: raw.manufacturer,
    brand_slug: raw.brand_slug,
    model_slug: raw.model_slug,
    releaseDate: raw.release_date ?? '2024',
    hashrate: raw.hashrate,
    hashrateUnit: raw.hashrate_unit,
    algorithm: raw.algorithm,
    power: raw.power_watts,
    noise: raw.noise_db ?? 0,
    cooling: mapCoolingLabel(raw.cooling),
    price: 0,
    minableCoins: raw.minable_coins ?? [],
    vendorLinks: (raw.vendor_links ?? []).map((vl) => ({
      vendor: vl.domain,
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
    efficiencyLabel: computeEfficiencyLabel(raw.power_watts, raw.hashrate, raw.hashrate_unit),
  };
}

const ALL_CATALOG_MINERS: CatalogMinerWithF04[] = (
  rawCatalog as unknown as { miners: RawMinerRecord[] }
).miners
  .map(mapRawMiner)
  .filter((m) => m.f04Validation.valid);

export function getAllCatalogMiners(): CatalogMinerWithF04[] {
  return ALL_CATALOG_MINERS;
}

export const getCatalogMiners = getAllCatalogMiners;

export function getMinersByBrandSlug(brandSlug: string): CatalogMinerWithF04[] {
  const normalized = brandSlug.toLowerCase();
  return ALL_CATALOG_MINERS.filter((m) => m.brand_slug?.toLowerCase() === normalized);
}

export function getMinerByBrandAndSlug(
  brandSlug: string,
  slug: string
): CatalogMinerWithF04 | undefined {
  const normBrand = brandSlug.toLowerCase();
  const normSlug = slug.toLowerCase();
  return ALL_CATALOG_MINERS.find(
    (m) =>
      m.brand_slug?.toLowerCase() === normBrand &&
      (m.model_slug?.toLowerCase() === normSlug || m.id.toLowerCase() === normSlug)
  );
}

export function getLatestOracleSnapshot() {
  return latestOracleSnapshotJson;
}

export interface MinerSnapshotProfitabilitySummary {
  profitability: Phase1ProfitabilityResult;
  provenance: {
    source: string;
    fetchedAtIso: string;
    sourceUpdatedAtIso: string | null;
    blockHeight: number | null;
    blockHash: string | null;
    snapshotId: string;
    initialStatus: OracleQualityStatus;
    responseSha256: string;
  };
}

export function evaluateMinerSnapshotProfitability(
  miner: Miner,
  electricityRateUsdPerKwh = 0.08,
  poolFeeRatio = 0.015
): MinerSnapshotProfitabilitySummary {
  const snapshot = getLatestOracleSnapshot();
  const hashrateHs = normalizeHashrateToHs(miner.hashrate, miner.hashrateUnit) ?? 0;
  const coolingLower = miner.cooling.toLowerCase() as 'air' | 'hydro' | 'immersion';
  const snapshotTsMs = Date.parse(snapshot.generated_at_iso) || Date.now();

  const btcPrice = snapshot.prices.BTC;
  const ltcPrice = snapshot.prices.LTC;
  const dogePrice = snapshot.prices.DOGE;
  const btcNet = snapshot.networks.BTC;
  const ltcNet = snapshot.networks.LTC;
  const dogeNet = snapshot.networks.DOGE;

  const profitability = calculatePhase1Profitability({
    algorithm: miner.algorithm,
    hashrateHs,
    powerWatts: miner.power,
    coolingType: coolingLower,
    pueOverheadFactor: miner.cooling_infra_spec?.pue_overhead_factor,
    electricityRateUsdPerKwh,
    poolFeeRatio,
    knownCapexUsd: miner.price > 0 ? miner.price : null,
    btcOracle:
      btcNet.difficulty && btcNet.blockReward && btcPrice.priceUsd
        ? {
            coin: 'BTC',
            difficulty: btcNet.difficulty,
            blockReward: btcNet.blockReward,
            priceUsd: btcPrice.priceUsd,
            status: btcNet.status as OracleQualityStatus,
            timestampMs: snapshotTsMs,
          }
        : null,
    ltcOracle:
      ltcNet.difficulty && ltcNet.blockReward && ltcPrice.priceUsd
        ? {
            coin: 'LTC',
            difficulty: ltcNet.difficulty,
            blockReward: ltcNet.blockReward,
            priceUsd: ltcPrice.priceUsd,
            status: ltcNet.status as OracleQualityStatus,
            timestampMs: snapshotTsMs,
          }
        : null,
    dogeOracle:
      dogeNet.difficulty && dogeNet.blockReward && dogePrice.priceUsd
        ? {
            coin: 'DOGE',
            difficulty: dogeNet.difficulty,
            blockReward: dogeNet.blockReward,
            priceUsd: dogePrice.priceUsd,
            status: dogeNet.status as OracleQualityStatus,
            timestampMs: snapshotTsMs,
          }
        : null,
  });

  const isScrypt = miner.algorithm.trim().toLowerCase() === 'scrypt';
  const activeNet = isScrypt ? dogeNet : btcNet;

  return {
    profitability,
    provenance: {
      source: isScrypt
        ? `${ltcNet.source} + ${dogeNet.source} + ${ltcPrice.source}`
        : `${btcNet.source} + ${btcPrice.source}`,
      fetchedAtIso: activeNet.fetchedAtIso,
      sourceUpdatedAtIso: activeNet.sourceUpdatedAtIso,
      blockHeight: activeNet.blockHeight,
      blockHash: activeNet.blockHash,
      snapshotId: snapshot.snapshot_id,
      initialStatus: activeNet.status as OracleQualityStatus,
      responseSha256: snapshot.response_sha256,
    },
  };
}

export function getOffersForMiner(miner: Miner): OfferWithMonetization[] {
  const links = miner.vendorLinks ?? [];
  const offers: OfferWithMonetization[] = [];

  for (const link of links) {
    const cleanDomain = link.vendor.toLowerCase().replace(/^www\./, '');
    const vendorRecord = vendorByDomain.get(cleanDomain);
    if (!vendorRecord) continue;

    offers.push({
      id: `${miner.id}-${vendorRecord.id ?? cleanDomain}`,
      vendorName: vendorRecord.name,
      url: link.url,
      price: null, // Strictly fail-closed ("Price on request" / unverified live price -> null)
      currency: 'USD',
      in_stock: true,
      is_sponsored: false,
      is_affiliate: vendorRecord.status === 'legit',
      landed_cost_profile: {
        incoterm: 'unknown',
        shipping_from_country: 'unbekannt',
        vat_included: null,
      },
      vendorTrust: vendorRecord,
    });
  }

  return offers;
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

export function getSoloMiningDevices(): SoloDeviceEntry[] {
  const bitaxeCatalogImg = ALL_CATALOG_MINERS.find((m) =>
    m.name.toLowerCase().includes('bitaxe')
  )?.imageUrl;
  const nerdqaxeCatalogImg = ALL_CATALOG_MINERS.find((m) =>
    m.name.toLowerCase().includes('nerdqaxe')
  )?.imageUrl;

  const referenceEntries: SoloDeviceEntry[] = [
    {
      slug: 'bitaxe-gamma-601',
      name: BTC_SOLO_REFERENCE_DEVICES.BITAXE_GAMMA_601.name,
      manufacturer: 'Bitaxe (Open Source)',
      hashrateThs: BTC_SOLO_REFERENCE_DEVICES.BITAXE_GAMMA_601.hashrateThs,
      powerWatts: 18,
      noiseDb: 32,
      imageUrl: bitaxeCatalogImg,
      soloOdds: calculateBtcSoloOdds(
        BTC_SOLO_REFERENCE_DEVICES.BITAXE_GAMMA_601.hashrateHs,
        BTC_SOLO_REFERENCE_DIFFICULTY
      ),
    },
    {
      slug: 'nerdqaxe-plus-plus-bm1370',
      name: BTC_SOLO_REFERENCE_DEVICES.NERDQAXE_PLUS_PLUS_BM1370.name,
      manufacturer: 'NerdQAxe (Open Source)',
      hashrateThs: BTC_SOLO_REFERENCE_DEVICES.NERDQAXE_PLUS_PLUS_BM1370.hashrateThs,
      powerWatts: 72,
      noiseDb: 36,
      imageUrl: nerdqaxeCatalogImg ?? bitaxeCatalogImg,
      soloOdds: calculateBtcSoloOdds(
        BTC_SOLO_REFERENCE_DEVICES.NERDQAXE_PLUS_PLUS_BM1370.hashrateHs,
        BTC_SOLO_REFERENCE_DIFFICULTY
      ),
    },
  ];

  const catalogSolo = ALL_CATALOG_MINERS.filter(
    (m) => m.solo_lottery_metrics?.is_solo_capable
  ).map((m) => {
    const slug = m.model_slug || m.id;
    return {
      slug,
      name: m.name,
      manufacturer: m.manufacturer,
      hashrateThs: m.hashrate,
      powerWatts: m.power,
      noiseDb: m.noise,
      imageUrl: m.imageUrl,
      soloOdds: calculateBtcSoloOdds(m.hashrate * 1e12, BTC_SOLO_REFERENCE_DIFFICULTY),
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
