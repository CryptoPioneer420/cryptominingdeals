import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  validateHydroContract,
  clearQuarantineLog,
  getQuarantineLog,
  type F04CoolingType,
  type F04Algorithm,
  type F04HashrateUnit,
} from '../src/lib/validators/hydroContract';
import {
  resolveVendorTrustBadge,
  isBadgePrefixConsistent,
  type VendorTrustRecord,
} from '../src/data/uiTrustBadges';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export interface PreparedMinerSeedRow {
  id: string;
  full_name: string;
  manufacturer: string;
  brand_slug: string;
  model_slug: string;
  algorithm: string;
  hashrate: number;
  hashrate_unit: string;
  power_watts: number;
  cooling: F04CoolingType;
  cooling_infra_spec: Record<string, unknown>;
  solo_lottery_metrics: Record<string, unknown> | null;
  calculability_status: 'calculable' | 'not_calculable';
  can_calculate_profit: boolean;
  can_calculate_net_with_cooling: boolean;
  missing_calculation_fields: string[];
}

export interface QuarantineAuditRow {
  miner_id: string;
  full_name: string;
  rejection_reasons: string[];
  raw_payload: Record<string, unknown>;
  quarantined_at: string;
}

export interface PreparedVendorSeedRow {
  id: string;
  vendor_name: string;
  domain: string;
  url: string;
  trust_status: string;
  badge_key: string;
  badge_label_de: string;
  badge_label_en: string;
  evidence_urls: string[];
  verified_at: string;
  snapshot_ref: string;
  snapshot_sha256: string;
  criteria_version: string;
  notes: string;
}

export interface SeedAuditReport {
  generatedAt: string;
  mode: 'dry_run' | 'supabase_live_upsert';
  miners: {
    totalInNormalizedData: number;
    f04ValidCount: number;
    f04RejectedQuarantinedCount: number;
    calculableCount: number;
    notCalculableCount: number;
    hydroCanCalculateNetWithCoolingCount: number;
    breakdownByAlgorithm: {
      sha256Calculable: number;
      scryptCalculable: number;
      otherSpecOnlyNotCalculable: number;
    };
    quarantinedCases: Array<{
      miner_id: string;
      full_name: string;
      rejection_reasons: string[];
    }>;
  };
  vendors: {
    totalInSeed: number;
    validPrefixAndEvidenceCount: number;
    invalidOrUnverifiedCount: number;
    countsByStatus: {
      legit: number;
      suspect: number;
      scam: number;
    };
  };
}

function mapRawCoolingToF04(rawCooling: unknown): unknown {
  if (typeof rawCooling !== 'string') return rawCooling;
  const lower = rawCooling.trim().toLowerCase();
  if (lower === 'air' || lower === 'passive') return 'air';
  if (lower === 'hydro') return 'hydro';
  if (lower === 'immersion') return 'immersion';
  return rawCooling;
}

function mapRawAlgorithmToF04(rawAlgo: unknown): F04Algorithm | undefined {
  if (typeof rawAlgo !== 'string' || !rawAlgo.trim()) return undefined;
  const norm = rawAlgo.trim().toLowerCase();
  if (norm === 'sha-256') return 'SHA-256';
  if (norm === 'scrypt') return 'Scrypt';
  return 'other';
}

function mapRawHashrateUnitToF04(rawUnit: unknown): F04HashrateUnit | undefined {
  if (typeof rawUnit !== 'string' || !rawUnit.trim()) return undefined;
  const norm = rawUnit.trim().toLowerCase();
  if (norm === 'h/s') return 'H/s';
  if (norm === 'th/s') return 'TH/s';
  if (norm === 'gh/s') return 'GH/s';
  if (norm === 'mh/s') return 'MH/s';
  return undefined;
}

function computeEfficiencyJPerTh(
  powerW: unknown,
  hashrate: unknown,
  rawUnit: unknown
): number | undefined {
  if (
    typeof powerW !== 'number' ||
    !Number.isFinite(powerW) ||
    powerW <= 0 ||
    typeof hashrate !== 'number' ||
    !Number.isFinite(hashrate) ||
    hashrate <= 0
  ) {
    return undefined;
  }
  const unit = typeof rawUnit === 'string' ? rawUnit.trim().toLowerCase() : 'th/s';
  // Convert nominal hashrate to TH/s equivalent if unit is H/s, KH/s, MH/s, GH/s, TH/s, PH/s
  const thMultipliers: Record<string, number> = {
    'h/s': 1e-12,
    'kh/s': 1e-9,
    'mh/s': 1e-6,
    'gh/s': 1e-3,
    'th/s': 1,
    'ph/s': 1e3,
  };
  const mult = thMultipliers[unit] ?? 1;
  const thEquivalent = hashrate * mult;
  if (thEquivalent <= 0 || !Number.isFinite(thEquivalent)) return undefined;
  return Number((powerW / thEquivalent).toFixed(6));
}

function buildF04CandidateFromRawMiner(raw: Record<string, unknown>): Record<string, unknown> {
  const candidate: Record<string, unknown> = {
    cooling_type: mapRawCoolingToF04(raw.cooling),
    hashrate_nominal: raw.hashrate,
    power_w: raw.power_watts,
  };

  const eff = computeEfficiencyJPerTh(raw.power_watts, raw.hashrate, raw.hashrate_unit);
  if (eff !== undefined) {
    candidate.efficiency_j_per_th = eff;
  }

  // Mode O fields (only attach when defined and non-null)
  const modelStr =
    typeof raw.model === 'string' && raw.model.trim()
      ? raw.model.trim()
      : typeof raw.full_name === 'string' && raw.full_name.trim()
      ? raw.full_name.trim()
      : undefined;
  if (modelStr) candidate.model = modelStr;

  if (typeof raw.manufacturer === 'string' && raw.manufacturer.trim()) {
    candidate.manufacturer = raw.manufacturer.trim();
  }

  const f04Algo = mapRawAlgorithmToF04(raw.algorithm);
  if (f04Algo) candidate.algorithm = f04Algo;

  const f04Unit = mapRawHashrateUnitToF04(raw.hashrate_unit);
  if (f04Unit) {
    candidate.hashrate_unit = f04Unit;
    candidate.efficiency_unit = f04Algo === 'Scrypt' ? 'J/GH' : 'J/TH';
  }

  if (typeof raw.source_url === 'string' && raw.source_url.startsWith('http')) {
    candidate.source_urls = [raw.source_url];
    candidate.verified_at = '2026-11-05T22:50:00+02:00';
  }

  const infra = (raw.cooling_infra_spec ?? {}) as Record<string, unknown>;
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
  } else if (typeof raw.voltage === 'string' && raw.voltage.trim()) {
    candidate.voltage = raw.voltage.trim();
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

  // Mode N fields (nullable: values <= 0 or empty cleanly normalize to null)
  candidate.noise_db =
    typeof raw.noise_db === 'number' && raw.noise_db > 0 && raw.noise_db <= 120
      ? raw.noise_db
      : null;
  candidate.rack_form_factor =
    typeof raw.rack_format === 'string' && raw.rack_format.trim() ? raw.rack_format.trim() : null;
  const computedWeightKg =
    typeof raw.net_weight_kg === 'number' && raw.net_weight_kg > 0
      ? raw.net_weight_kg
      : typeof raw.weight_grams === 'number' && raw.weight_grams > 0
      ? Number((raw.weight_grams / 1000).toFixed(2))
      : null;
  candidate.net_weight_kg =
    computedWeightKg !== null && computedWeightKg > 0 ? computedWeightKg : null;
  candidate.pressure_bar =
    typeof raw.pressure_bar === 'number' && raw.pressure_bar > 0 ? raw.pressure_bar : null;

  if (typeof raw.dimensions === 'string') {
    const dimMatch = raw.dimensions
      .trim()
      .match(/^(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(?:mm)?$/i);
    candidate.dimensions_mm = dimMatch ? raw.dimensions.trim() : null;
  } else {
    candidate.dimensions_mm = null;
  }

  return candidate;
}

export function runSeedValidationBatch(): {
  validMiners: PreparedMinerSeedRow[];
  quarantinedMiners: Array<{
    miner_id: string;
    full_name: string;
    rejection_reasons: string[];
    raw_payload: Record<string, unknown>;
    quarantined_at: string;
  }>;
  validVendors: PreparedVendorSeedRow[];
  report: SeedAuditReport;
} {
  clearQuarantineLog();

  const normalizedPath = path.join(ROOT_DIR, 'scripts', 'normalized-data-v2.json');
  const vendorsSeedPath = path.join(ROOT_DIR, 'src', 'data', 'vendors-v2-seed.json');

  const rawNormalized = JSON.parse(fs.readFileSync(normalizedPath, 'utf-8')) as {
    miners: Array<Record<string, unknown>>;
  };
  const rawVendorSeed = JSON.parse(fs.readFileSync(vendorsSeedPath, 'utf-8')) as {
    vendors: VendorTrustRecord[];
  };

  const validMiners: PreparedMinerSeedRow[] = [];
  const quarantinedMiners: Array<{
    miner_id: string;
    full_name: string;
    rejection_reasons: string[];
    raw_payload: Record<string, unknown>;
    quarantined_at: string;
  }> = [];

  let calculableCount = 0;
  let notCalculableCount = 0;
  let hydroCanCalculateNetWithCoolingCount = 0;
  let sha256Calculable = 0;
  let scryptCalculable = 0;
  let otherSpecOnlyNotCalculable = 0;

  for (const rawMiner of rawNormalized.miners) {
    const minerId = String(rawMiner.id ?? 'unknown');
    const fullName = String(rawMiner.full_name ?? minerId);
    const f04Candidate = buildF04CandidateFromRawMiner(rawMiner);
    const validation = validateHydroContract(f04Candidate);

    if (!validation.valid || !validation.sanitizedSpec) {
      quarantinedMiners.push({
        miner_id: minerId,
        full_name: fullName,
        rejection_reasons: validation.rejectionReasons,
        raw_payload: rawMiner,
        quarantined_at: validation.quarantineEntry?.quarantinedAt ?? new Date().toISOString(),
      });
      continue;
    }

    if (validation.calculabilityStatus === 'calculable') {
      calculableCount += 1;
      if (validation.sanitizedSpec.algorithm === 'SHA-256') {
        sha256Calculable += 1;
      } else if (validation.sanitizedSpec.algorithm === 'Scrypt') {
        scryptCalculable += 1;
      }
    } else {
      notCalculableCount += 1;
      otherSpecOnlyNotCalculable += 1;
    }

    if (
      validation.sanitizedSpec.cooling_type === 'hydro' &&
      validation.canCalculateNetWithCooling
    ) {
      hydroCanCalculateNetWithCoolingCount += 1;
    }

    validMiners.push({
      id: minerId,
      full_name: fullName,
      manufacturer: String(rawMiner.manufacturer ?? 'Unknown'),
      brand_slug: String(rawMiner.brand_slug ?? 'unknown'),
      model_slug: String(rawMiner.model_slug ?? minerId),
      algorithm: String(rawMiner.algorithm ?? 'Unknown'),
      hashrate: validation.sanitizedSpec.hashrate_nominal,
      hashrate_unit: String(rawMiner.hashrate_unit ?? 'TH/s'),
      power_watts: validation.sanitizedSpec.power_w,
      cooling: validation.sanitizedSpec.cooling_type,
      cooling_infra_spec: {
        ...(typeof rawMiner.cooling_infra_spec === 'object' && rawMiner.cooling_infra_spec !== null
          ? (rawMiner.cooling_infra_spec as Record<string, unknown>)
          : {}),
        f04_validated: true,
        calculability_status: validation.calculabilityStatus,
        can_calculate_net_with_cooling: validation.canCalculateNetWithCooling,
      },
      solo_lottery_metrics:
        typeof rawMiner.solo_lottery_metrics === 'object' && rawMiner.solo_lottery_metrics !== null
          ? (rawMiner.solo_lottery_metrics as Record<string, unknown>)
          : null,
      calculability_status: validation.calculabilityStatus,
      can_calculate_profit: validation.canCalculateProfit,
      can_calculate_net_with_cooling: validation.canCalculateNetWithCooling,
      missing_calculation_fields: validation.missingCalculationFields,
    });
  }

  // Validate 32 Vendors
  const validVendors: PreparedVendorSeedRow[] = [];
  let invalidOrUnverifiedVendorCount = 0;
  const countsByStatus = { legit: 0, suspect: 0, scam: 0 };

  for (const vendor of rawVendorSeed.vendors) {
    const resolvedDe = resolveVendorTrustBadge(vendor, 'de');
    const resolvedEn = resolveVendorTrustBadge(vendor, 'en');
    const prefixConsistent = isBadgePrefixConsistent(vendor.status, vendor.badge_key);

    if (!resolvedDe.isValid || !prefixConsistent) {
      invalidOrUnverifiedVendorCount += 1;
      continue;
    }

    if (vendor.status === 'legit') countsByStatus.legit += 1;
    if (vendor.status === 'suspect') countsByStatus.suspect += 1;
    if (vendor.status === 'scam') countsByStatus.scam += 1;

    validVendors.push({
      id: String(vendor.id ?? vendor.domain ?? vendor.name),
      vendor_name: vendor.name,
      domain: String(vendor.domain ?? ''),
      url: vendor.url,
      trust_status: String(vendor.status),
      badge_key: String(vendor.badge_key),
      badge_label_de: resolvedDe.badgeLabel,
      badge_label_en: resolvedEn.badgeLabel,
      evidence_urls: resolvedDe.evidenceUrls,
      verified_at: String(vendor.verified_at ?? '2026-11-05T22:39:00+02:00'),
      snapshot_ref: String(vendor.snapshot_ref ?? 'docs/vendor-matrix.md#p1-vend-03'),
      snapshot_sha256: String(vendor.snapshot_sha256 ?? ''),
      criteria_version: String(vendor.criteria_version ?? 'R2-P1-VEND-03'),
      notes: String(vendor.notes ?? ''),
    });
  }

  const report: SeedAuditReport = {
    generatedAt: new Date().toISOString(),
    mode: 'dry_run',
    miners: {
      totalInNormalizedData: rawNormalized.miners.length,
      f04ValidCount: validMiners.length,
      f04RejectedQuarantinedCount: getQuarantineLog().length,
      calculableCount,
      notCalculableCount,
      hydroCanCalculateNetWithCoolingCount,
      breakdownByAlgorithm: {
        sha256Calculable,
        scryptCalculable,
        otherSpecOnlyNotCalculable,
      },
      quarantinedCases: quarantinedMiners.map((q) => ({
        miner_id: q.miner_id,
        full_name: q.full_name,
        rejection_reasons: q.rejection_reasons,
      })),
    },
    vendors: {
      totalInSeed: rawVendorSeed.vendors.length,
      validPrefixAndEvidenceCount: validVendors.length,
      invalidOrUnverifiedCount: invalidOrUnverifiedVendorCount,
      countsByStatus,
    },
  };

  return {
    validMiners,
    quarantinedMiners,
    validVendors,
    report,
  };
}

async function main() {
  const { validMiners, quarantinedMiners, validVendors, report } = runSeedValidationBatch();

  const supabaseUrl = process.env.PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (supabaseUrl && serviceRoleKey) {
    report.mode = 'supabase_live_upsert';
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });

    // Upsert valid miners
    const { error: minerErr } = await supabaseAdmin.from('miners').upsert(
      validMiners.map((m) => ({
        id: m.id,
        full_name: m.full_name,
        manufacturer: m.manufacturer,
        brand_slug: m.brand_slug,
        model_slug: m.model_slug,
        algorithm: m.algorithm,
        hashrate: m.hashrate,
        hashrate_unit: m.hashrate_unit,
        power_watts: m.power_watts,
        cooling: m.cooling,
        cooling_infra_spec: m.cooling_infra_spec,
        solo_lottery_metrics: m.solo_lottery_metrics,
      })),
      { onConflict: 'id' }
    );
    if (minerErr) {
      console.error('[seed-supabase-v2] Error upserting miners:', minerErr.message);
    }

    // Insert quarantined payloads into hydro_spec_quarantine_log
    if (quarantinedMiners.length > 0) {
      const { error: qErr } = await supabaseAdmin.from('hydro_spec_quarantine_log').insert(
        quarantinedMiners.map((q) => ({
          miner_id: q.miner_id,
          raw_payload: q.raw_payload,
          rejection_reasons: q.rejection_reasons,
          quarantined_at: q.quarantined_at,
        }))
      );
      if (qErr) {
        console.error('[seed-supabase-v2] Error logging quarantine rows:', qErr.message);
      }
    }

    // Upsert 32 vendors into merchant_accounts
    const { error: vendorErr } = await supabaseAdmin.from('merchant_accounts').upsert(
      validVendors.map((v) => ({
        company_name: v.vendor_name,
        company_website: v.url,
        trust_status: v.trust_status,
        badge_key: v.badge_key,
        evidence_urls: v.evidence_urls,
        verified_at: v.verified_at,
        snapshot_ref: v.snapshot_ref,
        snapshot_sha256: v.snapshot_sha256,
        criteria_version: v.criteria_version,
        vendor_trust_meta: {
          status: v.trust_status,
          badge_key: v.badge_key,
          evidence_urls: v.evidence_urls,
          verified_at: v.verified_at,
          snapshot_ref: v.snapshot_ref,
          snapshot_sha256: v.snapshot_sha256,
          criteria_version: v.criteria_version,
          notes: v.notes,
        },
      })),
      { onConflict: 'company_name' }
    );
    if (vendorErr) {
      console.error('[seed-supabase-v2] Error upserting vendors:', vendorErr.message);
    }
  }

  const outDir = path.join(ROOT_DIR, 'docs', '_scratch');
  fs.mkdirSync(outDir, { recursive: true });
  const reportPath = path.join(outDir, 'seed-dry-run-report.json');
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', 'utf-8');

  console.log('=== [seed-supabase-v2] F04 & Vendor Audit Summary ===');
  console.log(`Mode:                           ${report.mode}`);
  console.log(`Total Miners in Seed:           ${report.miners.totalInNormalizedData}`);
  console.log(`F04 Valid Miners:               ${report.miners.f04ValidCount}`);
  console.log(`  ├─ Calculable (SHA-256/Scrypt): ${report.miners.calculableCount} (SHA-256: ${report.miners.breakdownByAlgorithm.sha256Calculable}, Scrypt: ${report.miners.breakdownByAlgorithm.scryptCalculable})`);
  console.log(`  └─ Spec-Only (not_calculable):  ${report.miners.notCalculableCount}`);
  console.log(`F04 Quarantined Miners:         ${report.miners.f04RejectedQuarantinedCount}`);
  console.log(`Hydro w/ PUE Net-Cooling Ready: ${report.miners.hydroCanCalculateNetWithCoolingCount}`);
  console.log(`Total Vendors in Seed:          ${report.vendors.totalInSeed}`);
  console.log(`Valid Vendors (Prefix+Evidence): ${report.vendors.validPrefixAndEvidenceCount} (legit: ${report.vendors.countsByStatus.legit}, suspect: ${report.vendors.countsByStatus.suspect}, scam: ${report.vendors.countsByStatus.scam})`);
  console.log(`Report written to:              ${reportPath}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
