import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CoolingInfraSpec, SoloLotteryMetrics } from '../src/types/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface RawMiner {
  id: string;
  full_name: string;
  manufacturer: string;
  model: string;
  also_known_as: string | null;
  algorithm: string;
  hashrate: number;
  hashrate_unit: string;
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
  minable_coins: string[];
  vendor_links: Array<{
    domain: string;
    name: string;
    url: string;
  }>;
}

interface EnrichedMiner extends RawMiner {
  brand_slug: string;
  model_slug: string;
  net_weight_kg: number | null;
  pressure_bar: number | null;
  cooling_infra_spec: CoolingInfraSpec;
  solo_lottery_metrics: SoloLotteryMetrics | null;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/\+\+/g, '-plus-plus')
    .replace(/\+/g, '-plus')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildCoolingInfraSpec(miner: RawMiner): CoolingInfraSpec {
  const isHydro =
    miner.cooling?.toLowerCase() === 'hydro' || /\bhyd(ro)?\b/i.test(miner.full_name);
  const isImmersion =
    miner.cooling?.toLowerCase() === 'immersion' || /\bimmersion\b/i.test(miner.full_name);

  if (isHydro) {
    return {
      cooling_type: 'hydro',
      pue_overhead_factor: 0.05,
      dry_cooler_or_cdu_required: true,
      voltage: miner.voltage ?? '380-415V',
      phase: 3,
      heat_reuse_potential_kw: Number(((miner.power_watts * 0.95) / 1000).toFixed(2)),
    };
  }

  if (isImmersion) {
    return {
      cooling_type: 'immersion',
      pue_overhead_factor: 0.04,
      dry_cooler_or_cdu_required: true,
      voltage: miner.voltage ?? '380-415V',
      phase: 3,
      heat_reuse_potential_kw: Number(((miner.power_watts * 0.96) / 1000).toFixed(2)),
    };
  }

  return {
    cooling_type: 'air',
    pue_overhead_factor: 0.15,
    dry_cooler_or_cdu_required: false,
    voltage: miner.voltage ?? undefined,
    heat_reuse_potential_kw: Number(((miner.power_watts * 0.85) / 1000).toFixed(2)),
  };
}

function buildSoloLotteryMetrics(miner: RawMiner): SoloLotteryMetrics | null {
  const soloPattern = /\b(bitaxe|nerdqaxe|nerdminer|lucky\s*miner|avalon\s*nano|apollo)\b/i;
  const isSoloCapable =
    soloPattern.test(miner.full_name) ||
    soloPattern.test(miner.manufacturer) ||
    soloPattern.test(miner.model);

  if (!isSoloCapable) {
    return null;
  }

  return {
    is_solo_capable: true,
  };
}

function main() {
  const inputPath = path.join(__dirname, 'normalized-data.json');
  const outputPath = path.join(__dirname, 'normalized-data-v2.json');

  const rawContent = fs.readFileSync(inputPath, 'utf-8');
  const parsed = JSON.parse(rawContent) as { miners: RawMiner[]; [key: string]: unknown };

  const usedRouteSlugs = new Set<string>();
  let hydroCount = 0;
  let soloCount = 0;

  const enrichedMiners: EnrichedMiner[] = parsed.miners.map((miner) => {
    const brand_slug = slugify(miner.manufacturer || 'unknown');
    let baseModelSlug = slugify(miner.model || miner.id);

    // Strip leading brand_slug prefix if model_slug redundantly starts with it
    if (baseModelSlug.startsWith(`${brand_slug}-`) && baseModelSlug.length > brand_slug.length + 1) {
      baseModelSlug = baseModelSlug.slice(brand_slug.length + 1);
    }

    let model_slug = baseModelSlug || slugify(miner.id);
    const routeKey = `${brand_slug}/${model_slug}`;
    if (usedRouteSlugs.has(routeKey)) {
      model_slug = `${model_slug}-${slugify(String(miner.hashrate))}${slugify(miner.hashrate_unit)}`;
    }
    usedRouteSlugs.add(`${brand_slug}/${model_slug}`);

    const cooling_infra_spec = buildCoolingInfraSpec(miner);
    if (cooling_infra_spec.cooling_type === 'hydro') {
      hydroCount++;
    }

    const solo_lottery_metrics = buildSoloLotteryMetrics(miner);
    if (solo_lottery_metrics?.is_solo_capable) {
      soloCount++;
    }

    const normalizedNoiseDb =
      typeof miner.noise_db === 'number' && Number.isFinite(miner.noise_db) && miner.noise_db > 0
        ? miner.noise_db
        : null;

    const rawWeightGrams =
      typeof miner.weight_grams === 'number' &&
      Number.isFinite(miner.weight_grams) &&
      miner.weight_grams > 0
        ? miner.weight_grams
        : null;
    const computedWeightKg =
      rawWeightGrams !== null ? Number((rawWeightGrams / 1000).toFixed(2)) : null;
    const net_weight_kg =
      computedWeightKg !== null && computedWeightKg > 0 ? computedWeightKg : null;
    const normalizedWeightGrams = net_weight_kg !== null ? rawWeightGrams : null;

    const rawPressureBar = (miner as unknown as { pressure_bar?: unknown }).pressure_bar;
    const pressure_bar =
      typeof rawPressureBar === 'number' && Number.isFinite(rawPressureBar) && rawPressureBar > 0
        ? rawPressureBar
        : null;

    return {
      ...miner,
      noise_db: normalizedNoiseDb,
      weight_grams: normalizedWeightGrams,
      net_weight_kg,
      pressure_bar,
      brand_slug,
      model_slug,
      cooling_infra_spec,
      solo_lottery_metrics,
    };
  });

  const outputPayload = {
    ...parsed,
    version: '2.0.0',
    generated_at: new Date().toISOString(),
    miners: enrichedMiners,
  };

  fs.writeFileSync(outputPath, JSON.stringify(outputPayload, null, 2), 'utf-8');

  console.log(`✅ V2 Seed preparation complete:`);
  console.log(`   - Total miners processed: ${enrichedMiners.length}`);
  console.log(`   - Hydro miners enriched:  ${hydroCount}`);
  console.log(`   - Solo lottery capable:   ${soloCount}`);
  console.log(`   - Output written to:      ${outputPath}`);
}

main();
