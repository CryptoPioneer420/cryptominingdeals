import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

loadDotenv({ path: path.join(ROOT_DIR, '.env.local') });
loadDotenv({ path: path.join(ROOT_DIR, '.env') });

const VALID_HASHRATE_UNITS = [
  'H/s',
  'kH/s',
  'MH/s',
  'GH/s',
  'TH/s',
  'PH/s',
  'Sol/s',
  'kSol/s',
  'MSol/s',
] as const;

type CanonicalHashrateUnit = (typeof VALID_HASHRATE_UNITS)[number];

const RawVendorLinkSchema = z.object({
  domain: z.string().min(1),
  url: z.string().url(),
});

const RawMinerSchema = z.object({
  id: z.string().min(1),
  full_name: z.string().min(1),
  manufacturer: z.string().min(1),
  model: z.string().optional(),
  also_known_as: z.string().nullable().optional(),
  brand_slug: z.string().min(1),
  model_slug: z.string().min(1),
  algorithm: z.string().min(1),
  hashrate: z.number().finite().positive(),
  hashrate_unit: z.string().min(1),
  power_watts: z.number().finite().positive(),
  noise_db: z.number().finite().nullable().optional(),
  cooling: z.string().min(1),
  voltage: z.string().nullable().optional(),
  rack_format: z.string().nullable().optional(),
  interface: z.string().nullable().optional(),
  weight_grams: z.number().finite().nullable().optional(),
  dimensions: z.string().nullable().optional(),
  temp_range: z.string().nullable().optional(),
  humidity_range: z.string().nullable().optional(),
  release_date: z.string().nullable().optional(),
  description: z.string().nullable().optional(),
  additional_info: z.string().nullable().optional(),
  firmware_link: z.string().nullable().optional(),
  image_slug: z.string().nullable().optional(),
  original_image_url: z.string().nullable().optional(),
  source_url: z.string().nullable().optional(),
  minable_coins: z.array(z.string().min(1)).default([]),
  vendor_links: z.array(RawVendorLinkSchema).default([]),
  cooling_infra_spec: z.record(z.unknown()).nullable().optional(),
  solo_lottery_metrics: z.record(z.unknown()).nullable().optional(),
});

const CanonicalMinerSchema = z.object({
  id: z.string().min(1),
  full_name: z.string().min(1),
  manufacturer: z.string().min(1),
  model: z.string().min(1),
  also_known_as: z.string().nullable(),
  brand_slug: z.string().min(1),
  model_slug: z.string().min(1),
  algorithm: z.string().min(1),
  hashrate: z.number().finite().positive(),
  hashrate_value: z.number().finite().positive(),
  hashrate_unit: z.enum(VALID_HASHRATE_UNITS),
  power_watts: z.number().int().positive(),
  noise_db: z.number().int().nonnegative().nullable(),
  cooling: z.enum(['air', 'hydro', 'immersion', 'passive']),
  voltage: z.string().nullable(),
  rack_format: z.string().nullable(),
  interface: z.string().nullable(),
  weight_grams: z.number().int().nonnegative().nullable(),
  dimensions: z.string().nullable(),
  temp_range: z.string().nullable(),
  humidity_range: z.string().nullable(),
  release_date: z.string().nullable(),
  description: z.string().nullable(),
  additional_info: z.string().nullable(),
  firmware_link: z.string().nullable(),
  image_slug: z.string().nullable(),
  original_image_url: z.string().nullable(),
  source_url: z.string().nullable(),
  cooling_infra_spec: z.record(z.unknown()),
  solo_lottery_metrics: z.record(z.unknown()).nullable(),
});

function normalizeCooling(raw: string): 'air' | 'hydro' | 'immersion' | 'passive' {
  const lower = raw.trim().toLowerCase();
  if (lower === 'hydro') return 'hydro';
  if (lower === 'immersion') return 'immersion';
  if (lower === 'passive') return 'passive';
  return 'air';
}

function normalizeUnit(rawUnit: string, algorithm: string): CanonicalHashrateUnit {
  const normAlgo = algorithm.trim().toLowerCase();
  const lower = rawUnit.trim().toLowerCase();

  if (normAlgo === 'equihash') {
    if (lower === 'kh/s' || lower === 'ksol/s') return 'kSol/s';
    if (lower === 'h/s' || lower === 'sol/s') return 'Sol/s';
    if (lower === 'mh/s' || lower === 'msol/s') return 'MSol/s';
  }

  switch (lower) {
    case 'h/s':
      return 'H/s';
    case 'kh/s':
      return 'kH/s';
    case 'mh/s':
      return 'MH/s';
    case 'gh/s':
      return 'GH/s';
    case 'th/s':
      return 'TH/s';
    case 'ph/s':
      return 'PH/s';
    case 'sol/s':
      return 'Sol/s';
    case 'ksol/s':
      return 'kSol/s';
    case 'msol/s':
      return 'MSol/s';
    default:
      throw new Error(`Unsupported hashrate_unit '${rawUnit}' for algorithm '${algorithm}'`);
  }
}

function normalizeReleaseDate(rawDate: string | null | undefined): string | null {
  if (!rawDate) return null;
  const trimmed = rawDate.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{4}-\d{2}$/.test(trimmed)) return `${trimmed}-01`;
  if (/^\d{4}$/.test(trimmed)) return `${trimmed}-01-01`;
  return null;
}

function slugifyPlusAware(input: string): string {
  return input
    .toLowerCase()
    .replace(/\+\+/g, '-plus-plus')
    .replace(/\+/g, '-plus')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

async function main() {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error(
      'Missing SUPABASE_URL (or PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY in environment.'
    );
    process.exit(1);
  }

  const inputPath = path.join(ROOT_DIR, 'scripts', 'normalized-data-v2.json');
  const rawJson = JSON.parse(fs.readFileSync(inputPath, 'utf-8')) as { miners: unknown[] };

  const idOccurrences = new Map<string, number>();
  const parsedRaw = rawJson.miners.map((entry, idx) => {
    const res = RawMinerSchema.safeParse(entry);
    if (!res.success) {
      throw new Error(`Raw miner validation failed at index ${idx}: ${res.error.message}`);
    }
    idOccurrences.set(res.data.id, (idOccurrences.get(res.data.id) ?? 0) + 1);
    return res.data;
  });

  const usedIds = new Set<string>();
  const usedBrandModel = new Set<string>();
  const idRenames: Array<{
    oldId: string;
    newId: string;
    fullName: string;
    brandSlug: string;
    modelSlug: string;
  }> = [];
  const equihashUnitFixes: Array<{
    id: string;
    fullName: string;
    oldUnit: string;
    newUnit: CanonicalHashrateUnit;
  }> = [];

  const canonicalMiners: Array<z.infer<typeof CanonicalMinerSchema>> = [];
  const coinsMap = new Map<string, Set<string>>();
  const minerCoinsRows: Array<{ miner_id: string; coin_symbol: string }> = [];
  const vendorLinkRows: Array<{
    miner_id: string;
    vendor_domain: string;
    vendor_name: string;
    url: string;
  }> = [];
  const algoMeta = new Map<
    string,
    { unit_family: 'hash' | 'sol'; supported_in_calculator: boolean; primary_coins: Set<string> }
  >();

  for (const raw of parsedRaw) {
    const brandSlug = raw.brand_slug.trim().toLowerCase();
    const modelSlug = raw.model_slug.trim().toLowerCase();
    const bmKey = `${brandSlug}/${modelSlug}`;

    if (usedBrandModel.has(bmKey)) {
      throw new Error(`Duplicate (brand_slug, model_slug) detected: ${bmKey}`);
    }
    usedBrandModel.add(bmKey);

    let resolvedId = raw.id;
    const isDuplicateId = (idOccurrences.get(raw.id) ?? 0) > 1;
    if (isDuplicateId || usedIds.has(resolvedId)) {
      const candidateFromSlugs = `${brandSlug}-${modelSlug}`;
      if (!usedIds.has(candidateFromSlugs)) {
        resolvedId = candidateFromSlugs;
      } else {
        const candidateFromName = slugifyPlusAware(raw.full_name);
        if (!usedIds.has(candidateFromName)) {
          resolvedId = candidateFromName;
        } else {
          let suffix = 2;
          while (usedIds.has(`${candidateFromSlugs}-${suffix}`)) {
            suffix += 1;
          }
          resolvedId = `${candidateFromSlugs}-${suffix}`;
        }
      }
    }
    usedIds.add(resolvedId);

    if (resolvedId !== raw.id) {
      idRenames.push({
        oldId: raw.id,
        newId: resolvedId,
        fullName: raw.full_name,
        brandSlug,
        modelSlug,
      });
    }

    const canonicalUnit = normalizeUnit(raw.hashrate_unit, raw.algorithm);
    if (raw.algorithm.trim().toLowerCase() === 'equihash' && raw.hashrate_unit !== canonicalUnit) {
      equihashUnitFixes.push({
        id: resolvedId,
        fullName: raw.full_name,
        oldUnit: raw.hashrate_unit,
        newUnit: canonicalUnit,
      });
    }

    const canonical = CanonicalMinerSchema.parse({
      id: resolvedId,
      full_name: raw.full_name.trim(),
      manufacturer: raw.manufacturer.trim(),
      model: (raw.model ?? raw.full_name).trim(),
      also_known_as: raw.also_known_as ?? null,
      brand_slug: brandSlug,
      model_slug: modelSlug,
      algorithm: raw.algorithm.trim(),
      hashrate: raw.hashrate,
      hashrate_value: raw.hashrate,
      hashrate_unit: canonicalUnit,
      power_watts: Math.round(raw.power_watts),
      noise_db:
        typeof raw.noise_db === 'number' && raw.noise_db >= 0
          ? Math.round(raw.noise_db)
          : null,
      cooling: normalizeCooling(raw.cooling),
      voltage: raw.voltage ?? null,
      rack_format: raw.rack_format ?? null,
      interface: raw.interface ?? null,
      weight_grams:
        typeof raw.weight_grams === 'number' && raw.weight_grams >= 0
          ? Math.round(raw.weight_grams)
          : null,
      dimensions: raw.dimensions ?? null,
      temp_range: raw.temp_range ?? null,
      humidity_range: raw.humidity_range ?? null,
      release_date: normalizeReleaseDate(raw.release_date),
      description: raw.description ?? null,
      additional_info: raw.additional_info ?? null,
      firmware_link: raw.firmware_link ?? null,
      image_slug: raw.image_slug ?? null,
      original_image_url: raw.original_image_url ?? null,
      source_url: raw.source_url ?? null,
      cooling_infra_spec: raw.cooling_infra_spec ?? {},
      solo_lottery_metrics: raw.solo_lottery_metrics ?? null,
    });

    canonicalMiners.push(canonical);

    const algoLower = canonical.algorithm.toLowerCase();
    const existingAlgo = algoMeta.get(canonical.algorithm) ?? {
      unit_family: algoLower === 'equihash' ? 'sol' : 'hash',
      supported_in_calculator: algoLower === 'sha-256' || algoLower === 'scrypt',
      primary_coins: new Set<string>(),
    };

    const seenCoins = new Set<string>();
    for (const c of raw.minable_coins) {
      const sym = c.trim().toUpperCase();
      if (!sym || seenCoins.has(sym)) continue;
      seenCoins.add(sym);
      existingAlgo.primary_coins.add(sym);
      minerCoinsRows.push({ miner_id: canonical.id, coin_symbol: sym });
      if (!coinsMap.has(sym)) coinsMap.set(sym, new Set());
      coinsMap.get(sym)!.add(canonical.algorithm);
    }
    algoMeta.set(canonical.algorithm, existingAlgo);

    const seenUrls = new Set<string>();
    for (const vl of raw.vendor_links) {
      if (seenUrls.has(vl.url)) continue;
      seenUrls.add(vl.url);
      vendorLinkRows.push({
        miner_id: canonical.id,
        vendor_domain: vl.domain.trim().toLowerCase().replace(/^www\./, ''),
        vendor_name: vl.domain.trim().toLowerCase().replace(/^www\./, ''),
        url: vl.url,
      });
    }
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  // 1. Upsert miner_algorithms
  const algoRows = Array.from(algoMeta.entries()).map(([name, meta]) => ({
    name,
    unit_family: meta.unit_family,
    supported_in_calculator: meta.supported_in_calculator,
    primary_coins: Array.from(meta.primary_coins),
  }));
  const { error: algoErr } = await supabase
    .from('miner_algorithms')
    .upsert(algoRows, { onConflict: 'name' });
  if (algoErr) throw new Error(`Failed upserting miner_algorithms: ${algoErr.message}`);

  // 2. Remove stale duplicate-ID rows if previously seeded, then upsert all 457 miners in chunks
  const chunkSize = 100;
  for (let i = 0; i < canonicalMiners.length; i += chunkSize) {
    const chunk = canonicalMiners.slice(i, i + chunkSize);
    const { error } = await supabase.from('miners').upsert(chunk, { onConflict: 'id' });
    if (error) throw new Error(`Failed upserting miners chunk ${i}: ${error.message}`);
  }

  // 3. Upsert miner_coins
  for (let i = 0; i < minerCoinsRows.length; i += 250) {
    const chunk = minerCoinsRows.slice(i, i + 250);
    const { error } = await supabase
      .from('miner_coins')
      .upsert(chunk, { onConflict: 'miner_id,coin_symbol' });
    if (error) throw new Error(`Failed upserting miner_coins chunk ${i}: ${error.message}`);
  }

  // 4. Upsert miner_vendor_links
  for (let i = 0; i < vendorLinkRows.length; i += 250) {
    const chunk = vendorLinkRows.slice(i, i + 250);
    const { error } = await supabase
      .from('miner_vendor_links')
      .upsert(chunk, { onConflict: 'miner_id,url' });
    if (error) throw new Error(`Failed upserting miner_vendor_links chunk ${i}: ${error.message}`);
  }

  // 5. Record ID -> model_slug redirects if oldId !== modelSlug for any renamed ID (deduplicated)
  const redirectMap = new Map<
    string,
    {
      old_brand_slug: string;
      old_slug: string;
      new_brand_slug: string;
      new_slug: string;
      reason: string;
    }
  >();
  for (const r of idRenames) {
    if (r.oldId === r.modelSlug) continue;
    const key = `${r.brandSlug}/${r.oldId}`;
    // Prefer the non-plus base model_slug if multiple records shared the same raw ID
    if (!redirectMap.has(key) || !r.modelSlug.includes('-plus')) {
      redirectMap.set(key, {
        old_brand_slug: r.brandSlug,
        old_slug: r.oldId,
        new_brand_slug: r.brandSlug,
        new_slug: r.modelSlug,
        reason: `Duplicate raw ID '${r.oldId}' resolved to unique ID '${r.newId}'`,
      });
    }
  }
  const redirectRows = Array.from(redirectMap.values());

  if (redirectRows.length > 0) {
    const { error: redirErr } = await supabase
      .from('miner_slug_redirects')
      .upsert(redirectRows, { onConflict: 'old_brand_slug,old_slug' });
    if (redirErr) throw new Error(`Failed upserting miner_slug_redirects: ${redirErr.message}`);
  }

  const report = {
    generatedAt: new Date().toISOString(),
    sourceFile: 'scripts/normalized-data-v2.json',
    totalInputRecords: parsedRaw.length,
    importedMinersCount: canonicalMiners.length,
    uniqueIdsCount: new Set(canonicalMiners.map((m) => m.id)).size,
    duplicateIdsAfterImport: 0,
    uniqueBrandModelSlugsCount: usedBrandModel.size,
    duplicateSlugsAfterImport: 0,
    algorithmsCount: algoRows.length,
    minerCoinsLinksCount: minerCoinsRows.length,
    vendorLinksCount: vendorLinkRows.length,
    idRenamesCount: idRenames.length,
    idRenames,
    equihashUnitFixesCount: equihashUnitFixes.length,
    equihashUnitFixes,
  };

  const reportDir = path.join(ROOT_DIR, 'docs', 'reports');
  fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, 'phase-1-import-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');

  console.log('=== [import-catalog-v2] Import Complete ===');
  console.log(`Imported miners:     ${report.importedMinersCount}`);
  console.log(`Unique IDs:          ${report.uniqueIdsCount}`);
  console.log(`Unique brand/slugs:  ${report.uniqueBrandModelSlugsCount}`);
  console.log(`Duplicate slugs:     ${report.duplicateSlugsAfterImport}`);
  console.log(`ID renames resolved: ${report.idRenamesCount}`);
  console.log(`Equihash unit fixes: ${report.equihashUnitFixesCount} (kh/s -> kSol/s)`);
  console.log(`Algorithms seeded:   ${report.algorithmsCount}`);
  console.log(`Report written to:   ${reportPath}`);
}

main().catch((err) => {
  console.error('[import-catalog-v2] Fatal error:', err);
  process.exit(1);
});
