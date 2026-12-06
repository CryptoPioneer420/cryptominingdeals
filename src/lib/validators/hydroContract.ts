/**
 * Field-wise Hydro & Hardware Contract Validator (F04 — §2 phase1-antigravity-brief.md)
 *
 * Strict validation rules:
 * - Zero silent type coercion (no string-to-number, boolean is never number, only Number.isFinite).
 * - Mode R (Required / Non-Nullable): Missing, undefined, null, wrong type, or violated constraint -> REJECT & QUARANTINE.
 * - Mode O (Optional / Non-Nullable): Undefined -> OMIT from output object. Explicit `null`, wrong type, or violated constraint -> REJECT & QUARANTINE.
 * - Mode N (Optional / Nullable): Undefined -> OMIT (or null if explicitly null). Explicit `null` -> preserved as `null`. Non-null wrong type or constraint -> REJECT & QUARANTINE.
 * - Product validation for calculation readiness: Missing `algorithm`, `hashrate_unit`, `efficiency_unit`, non-empty `source_urls`, or `verified_at` (or `algorithm === 'other'`) marks the spec as `not_calculable`.
 * - Hydro cooling check: If `cooling_type === 'hydro'` and `pue_overhead_factor` is missing, `canCalculateNetWithCooling` is `false` (never assume 0% cooling overhead silently).
 */

export type F04CoolingType = 'air' | 'hydro' | 'immersion';
export type F04Algorithm = 'SHA-256' | 'Scrypt' | 'Equihash' | 'other';
export type F04HashrateUnit =
  | 'H/s'
  | 'TH/s'
  | 'GH/s'
  | 'MH/s'
  | 'Sol/s'
  | 'kSol/s'
  | 'MSol/s';
export type F04EfficiencyUnit = 'J/TH' | 'J/GH' | 'J/kSol' | string;

export interface F04HardwareSpec {
  // Mode R (Required / Non-Nullable)
  cooling_type: F04CoolingType;
  hashrate_nominal: number;
  power_w: number;
  efficiency_j_per_th: number;

  // Mode O (Optional / Non-Nullable — omitted when unknown, never null)
  model?: string;
  manufacturer?: string;
  algorithm?: F04Algorithm;
  hashrate_unit?: F04HashrateUnit;
  efficiency_unit?: F04EfficiencyUnit;
  inlet_temp_range_c?: [number, number];
  flow_rate_l_min?: number | [number, number];
  coolant_type?: string[];
  heat_reuse_potential_kw?: number;
  dry_cooler_or_cdu_required?: boolean;
  voltage?: string;
  phase?: number;
  pue_overhead_factor?: number;
  source_urls?: string[];
  verified_at?: string;

  // Mode N (Optional / Nullable — null or omitted when unknown)
  outlet_temp_c?: number | null;
  pressure_bar?: number | null;
  pipe_connector_spec?: string | null;
  noise_db?: number | null;
  rack_form_factor?: string | null;
  net_weight_kg?: number | null;
  dimensions_mm?: string | [number, number, number] | null;
}

export interface QuarantineEntry {
  rawPayload: unknown;
  reasons: string[];
  quarantinedAt: string;
}

export type CalculabilityStatus = 'calculable' | 'not_calculable';

export interface F04ValidationResult {
  valid: boolean;
  status: 'accepted' | 'rejected_quarantined';
  calculabilityStatus: CalculabilityStatus;
  canCalculateProfit: boolean;
  canCalculateNetWithCooling: boolean;
  missingCalculationFields: string[];
  rejectionReasons: string[];
  sanitizedSpec: F04HardwareSpec | null;
  quarantineEntry: QuarantineEntry | null;
}

const quarantineStore: QuarantineEntry[] = [];

export function getQuarantineLog(): ReadonlyArray<QuarantineEntry> {
  return quarantineStore;
}

export function clearQuarantineLog(): void {
  quarantineStore.length = 0;
}

function isStrictFiniteNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

function isNonEmptyString(val: unknown): val is string {
  return typeof val === 'string' && val.trim().length > 0;
}

function isValidUri(val: unknown): val is string {
  if (!isNonEmptyString(val)) return false;
  try {
    const url = new URL(val);
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

function isValidIsoWithZone(val: unknown): val is string {
  if (!isNonEmptyString(val)) return false;
  // Matches standard ISO-8601 with 'Z' or '+/-HH:MM' or 'YYYY-MM-DD HH:MM(:SS) Asia/Nicosia'
  const isoZoneRegex =
    /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2}|\s+[A-Za-z_]+\/[A-Za-z_]+)$/;
  if (!isoZoneRegex.test(val.trim())) return false;
  return true;
}

function isValidDimensionsMm(val: unknown): val is string | [number, number, number] {
  if (Array.isArray(val)) {
    return (
      val.length === 3 &&
      isStrictFiniteNumber(val[0]) &&
      val[0] > 0 &&
      isStrictFiniteNumber(val[1]) &&
      val[1] > 0 &&
      isStrictFiniteNumber(val[2]) &&
      val[2] > 0
    );
  }
  if (isNonEmptyString(val)) {
    // Parse 3 positive numbers from e.g. "900 x 486 x 132mm" or "900×486×132 mm"
    const match = val
      .trim()
      .match(/^(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(?:mm)?$/i);
    if (!match) return false;
    const n1 = Number(match[1]);
    const n2 = Number(match[2]);
    const n3 = Number(match[3]);
    return n1 > 0 && n2 > 0 && n3 > 0;
  }
  return false;
}

const MODE_O_KEYS = [
  'model',
  'manufacturer',
  'algorithm',
  'hashrate_unit',
  'efficiency_unit',
  'inlet_temp_range_c',
  'flow_rate_l_min',
  'coolant_type',
  'heat_reuse_potential_kw',
  'dry_cooler_or_cdu_required',
  'voltage',
  'phase',
  'pue_overhead_factor',
  'source_urls',
  'verified_at',
] as const;

export function validateHydroContract(input: unknown): F04ValidationResult {
  const rejectionReasons: string[] = [];

  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    const entry: QuarantineEntry = {
      rawPayload: input,
      reasons: ['Input must be a non-null JSON object.'],
      quarantinedAt: new Date().toISOString(),
    };
    quarantineStore.push(entry);
    return {
      valid: false,
      status: 'rejected_quarantined',
      calculabilityStatus: 'not_calculable',
      canCalculateProfit: false,
      canCalculateNetWithCooling: false,
      missingCalculationFields: [],
      rejectionReasons: entry.reasons,
      sanitizedSpec: null,
      quarantineEntry: entry,
    };
  }

  const raw = input as Record<string, unknown>;

  // ==========================================================================
  // 1. Validate Mode R (Required / Non-Nullable)
  // ==========================================================================
  const coolingType = raw.cooling_type;
  if (
    coolingType !== 'air' &&
    coolingType !== 'hydro' &&
    coolingType !== 'immersion'
  ) {
    rejectionReasons.push(
      `Mode R violation on 'cooling_type': expected 'air' | 'hydro' | 'immersion', got ${JSON.stringify(coolingType)}`
    );
  }

  const hashrateNominal = raw.hashrate_nominal;
  if (!isStrictFiniteNumber(hashrateNominal) || hashrateNominal <= 0) {
    rejectionReasons.push(
      `Mode R violation on 'hashrate_nominal': expected finite number > 0, got ${JSON.stringify(hashrateNominal)}`
    );
  }

  const powerW = raw.power_w;
  if (!isStrictFiniteNumber(powerW) || powerW <= 0) {
    rejectionReasons.push(
      `Mode R violation on 'power_w': expected finite number > 0, got ${JSON.stringify(powerW)}`
    );
  }

  const efficiencyJPerTh = raw.efficiency_j_per_th;
  if (!isStrictFiniteNumber(efficiencyJPerTh) || efficiencyJPerTh <= 0) {
    rejectionReasons.push(
      `Mode R violation on 'efficiency_j_per_th': expected finite number > 0, got ${JSON.stringify(efficiencyJPerTh)}`
    );
  }

  // ==========================================================================
  // 2. Validate Mode O (Optional / Non-Nullable — explicit null is REJECTED)
  // ==========================================================================
  for (const key of MODE_O_KEYS) {
    if (key in raw && raw[key] === null) {
      rejectionReasons.push(
        `Mode O violation on '${key}': explicit null is forbidden (must be omitted when unknown).`
      );
    }
  }

  if (raw.model !== undefined && raw.model !== null && !isNonEmptyString(raw.model)) {
    rejectionReasons.push(`Mode O violation on 'model': must be a non-empty string.`);
  }

  if (
    raw.manufacturer !== undefined &&
    raw.manufacturer !== null &&
    !isNonEmptyString(raw.manufacturer)
  ) {
    rejectionReasons.push(`Mode O violation on 'manufacturer': must be a non-empty string.`);
  }

  if (
    raw.algorithm !== undefined &&
    raw.algorithm !== null &&
    raw.algorithm !== 'SHA-256' &&
    raw.algorithm !== 'Scrypt' &&
    raw.algorithm !== 'Equihash' &&
    raw.algorithm !== 'other'
  ) {
    rejectionReasons.push(
      `Mode O violation on 'algorithm': expected 'SHA-256' | 'Scrypt' | 'Equihash' | 'other', got ${JSON.stringify(raw.algorithm)}`
    );
  }

  if (
    raw.hashrate_unit !== undefined &&
    raw.hashrate_unit !== null &&
    raw.hashrate_unit !== 'H/s' &&
    raw.hashrate_unit !== 'TH/s' &&
    raw.hashrate_unit !== 'GH/s' &&
    raw.hashrate_unit !== 'MH/s' &&
    raw.hashrate_unit !== 'Sol/s' &&
    raw.hashrate_unit !== 'kSol/s' &&
    raw.hashrate_unit !== 'MSol/s'
  ) {
    rejectionReasons.push(
      `Mode O violation on 'hashrate_unit': expected 'H/s' | 'TH/s' | 'GH/s' | 'MH/s' | 'Sol/s' | 'kSol/s' | 'MSol/s', got ${JSON.stringify(raw.hashrate_unit)}`
    );
  }

  if (raw.efficiency_unit !== undefined && raw.efficiency_unit !== null) {
    if (!isNonEmptyString(raw.efficiency_unit)) {
      rejectionReasons.push(`Mode O violation on 'efficiency_unit': must be a non-empty string.`);
    } else if (raw.algorithm === 'SHA-256' && raw.efficiency_unit !== 'J/TH') {
      rejectionReasons.push(
        `Mode O violation on 'efficiency_unit': SHA-256 requires 'J/TH', got '${raw.efficiency_unit}'.`
      );
    } else if (raw.algorithm === 'Scrypt' && raw.efficiency_unit !== 'J/GH') {
      rejectionReasons.push(
        `Mode O violation on 'efficiency_unit': Scrypt requires 'J/GH', got '${raw.efficiency_unit}'.`
      );
    } else if (raw.algorithm === 'Equihash' && raw.efficiency_unit !== 'J/kSol') {
      rejectionReasons.push(
        `Mode O violation on 'efficiency_unit': Equihash requires 'J/kSol', got '${raw.efficiency_unit}'.`
      );
    }
  }

  if (raw.inlet_temp_range_c !== undefined && raw.inlet_temp_range_c !== null) {
    const val = raw.inlet_temp_range_c;
    if (
      !Array.isArray(val) ||
      val.length !== 2 ||
      !isStrictFiniteNumber(val[0]) ||
      !isStrictFiniteNumber(val[1]) ||
      val[0] <= -273.15 ||
      val[1] <= -273.15 ||
      val[0] > val[1]
    ) {
      rejectionReasons.push(
        `Mode O violation on 'inlet_temp_range_c': must be ascending tuple [min, max] > -273.15 °C.`
      );
    }
  }

  if (raw.flow_rate_l_min !== undefined && raw.flow_rate_l_min !== null) {
    const val = raw.flow_rate_l_min;
    const isSingleValid = isStrictFiniteNumber(val) && val > 0;
    const isTupleValid =
      Array.isArray(val) &&
      val.length === 2 &&
      isStrictFiniteNumber(val[0]) &&
      isStrictFiniteNumber(val[1]) &&
      val[0] > 0 &&
      val[1] > 0 &&
      val[0] <= val[1];
    if (!isSingleValid && !isTupleValid) {
      rejectionReasons.push(
        `Mode O violation on 'flow_rate_l_min': must be finite number > 0 or ascending tuple [min, max] > 0.`
      );
    }
  }

  if (raw.coolant_type !== undefined && raw.coolant_type !== null) {
    if (
      !Array.isArray(raw.coolant_type) ||
      !raw.coolant_type.every((item) => isNonEmptyString(item))
    ) {
      rejectionReasons.push(
        `Mode O violation on 'coolant_type': must be an array of non-empty strings.`
      );
    }
  }

  if (raw.heat_reuse_potential_kw !== undefined && raw.heat_reuse_potential_kw !== null) {
    const maxKw = isStrictFiniteNumber(powerW) ? powerW / 1000 : Infinity;
    if (
      !isStrictFiniteNumber(raw.heat_reuse_potential_kw) ||
      raw.heat_reuse_potential_kw < 0 ||
      raw.heat_reuse_potential_kw > maxKw + 1e-6
    ) {
      rejectionReasons.push(
        `Mode O violation on 'heat_reuse_potential_kw': must be finite number >= 0 and <= power_w/1000 (${maxKw} kW).`
      );
    }
  }

  if (
    raw.dry_cooler_or_cdu_required !== undefined &&
    raw.dry_cooler_or_cdu_required !== null &&
    typeof raw.dry_cooler_or_cdu_required !== 'boolean'
  ) {
    rejectionReasons.push(
      `Mode O violation on 'dry_cooler_or_cdu_required': must be boolean.`
    );
  }

  if (raw.voltage !== undefined && raw.voltage !== null && !isNonEmptyString(raw.voltage)) {
    rejectionReasons.push(`Mode O violation on 'voltage': must be a non-empty string.`);
  }

  if (raw.phase !== undefined && raw.phase !== null) {
    if (!isStrictFiniteNumber(raw.phase) || !Number.isInteger(raw.phase) || raw.phase < 1) {
      rejectionReasons.push(`Mode O violation on 'phase': must be an integer >= 1.`);
    }
  }

  if (raw.pue_overhead_factor !== undefined && raw.pue_overhead_factor !== null) {
    if (!isStrictFiniteNumber(raw.pue_overhead_factor) || raw.pue_overhead_factor < 0) {
      rejectionReasons.push(
        `Mode O violation on 'pue_overhead_factor': must be finite number >= 0.`
      );
    }
  }

  if (raw.source_urls !== undefined && raw.source_urls !== null) {
    if (!Array.isArray(raw.source_urls) || !raw.source_urls.every((u) => isValidUri(u))) {
      rejectionReasons.push(
        `Mode O violation on 'source_urls': must be an array of valid HTTP/HTTPS URIs.`
      );
    }
  }

  if (raw.verified_at !== undefined && raw.verified_at !== null) {
    if (!isValidIsoWithZone(raw.verified_at)) {
      rejectionReasons.push(
        `Mode O violation on 'verified_at': must be ISO-8601 date-time string with timezone.`
      );
    }
  }

  // ==========================================================================
  // 3. Validate Mode N (Optional / Nullable — null or omit, reject invalid type)
  // ==========================================================================
  if (raw.outlet_temp_c !== undefined && raw.outlet_temp_c !== null) {
    if (!isStrictFiniteNumber(raw.outlet_temp_c) || raw.outlet_temp_c <= -273.15) {
      rejectionReasons.push(
        `Mode N violation on 'outlet_temp_c': must be finite number > -273.15 or null.`
      );
    }
  }

  if (raw.pressure_bar !== undefined && raw.pressure_bar !== null) {
    if (!isStrictFiniteNumber(raw.pressure_bar) || raw.pressure_bar < 0) {
      rejectionReasons.push(
        `Mode N violation on 'pressure_bar': must be finite number >= 0 or null.`
      );
    }
  }

  if (raw.pipe_connector_spec !== undefined && raw.pipe_connector_spec !== null) {
    if (!isNonEmptyString(raw.pipe_connector_spec)) {
      rejectionReasons.push(
        `Mode N violation on 'pipe_connector_spec': must be a non-empty string or null.`
      );
    }
  }

  if (raw.noise_db !== undefined && raw.noise_db !== null) {
    if (!isStrictFiniteNumber(raw.noise_db) || raw.noise_db < 0) {
      rejectionReasons.push(
        `Mode N violation on 'noise_db': must be finite number >= 0 or null.`
      );
    }
  }

  if (raw.rack_form_factor !== undefined && raw.rack_form_factor !== null) {
    if (!isNonEmptyString(raw.rack_form_factor)) {
      rejectionReasons.push(
        `Mode N violation on 'rack_form_factor': must be a non-empty string or null.`
      );
    }
  }

  if (raw.net_weight_kg !== undefined && raw.net_weight_kg !== null) {
    if (!isStrictFiniteNumber(raw.net_weight_kg) || raw.net_weight_kg <= 0) {
      rejectionReasons.push(
        `Mode N violation on 'net_weight_kg': must be finite number > 0 or null.`
      );
    }
  }

  if (raw.dimensions_mm !== undefined && raw.dimensions_mm !== null) {
    if (!isValidDimensionsMm(raw.dimensions_mm)) {
      rejectionReasons.push(
        `Mode N violation on 'dimensions_mm': must be 3 positive mm dimensions or null.`
      );
    }
  }

  // If any R/O/N schema rule failed -> Reject & Quarantine
  if (rejectionReasons.length > 0) {
    const entry: QuarantineEntry = {
      rawPayload: input,
      reasons: rejectionReasons,
      quarantinedAt: new Date().toISOString(),
    };
    quarantineStore.push(entry);
    return {
      valid: false,
      status: 'rejected_quarantined',
      calculabilityStatus: 'not_calculable',
      canCalculateProfit: false,
      canCalculateNetWithCooling: false,
      missingCalculationFields: [],
      rejectionReasons,
      sanitizedSpec: null,
      quarantineEntry: entry,
    };
  }

  // Build clean sanitized spec (Mode O undefined keys are strictly omitted)
  const sanitizedSpec: F04HardwareSpec = {
    cooling_type: coolingType as F04CoolingType,
    hashrate_nominal: hashrateNominal as number,
    power_w: powerW as number,
    efficiency_j_per_th: efficiencyJPerTh as number,
  };

  for (const key of MODE_O_KEYS) {
    if (raw[key] !== undefined) {
      (sanitizedSpec as unknown as Record<string, unknown>)[key] = raw[key];
    }
  }

  const modeNKeys = [
    'outlet_temp_c',
    'pressure_bar',
    'pipe_connector_spec',
    'noise_db',
    'rack_form_factor',
    'net_weight_kg',
    'dimensions_mm',
  ] as const;

  for (const key of modeNKeys) {
    if (raw[key] !== undefined) {
      (sanitizedSpec as unknown as Record<string, unknown>)[key] = raw[key];
    }
  }

  // ==========================================================================
  // 4. Product Validation for Calculation Readiness
  // ==========================================================================
  const missingCalculationFields: string[] = [];

  if (!sanitizedSpec.algorithm || sanitizedSpec.algorithm === 'other') {
    missingCalculationFields.push('algorithm');
  }
  if (!sanitizedSpec.hashrate_unit) {
    missingCalculationFields.push('hashrate_unit');
  }
  if (!sanitizedSpec.efficiency_unit) {
    missingCalculationFields.push('efficiency_unit');
  }
  if (!sanitizedSpec.source_urls || sanitizedSpec.source_urls.length === 0) {
    missingCalculationFields.push('source_urls');
  }
  if (!sanitizedSpec.verified_at) {
    missingCalculationFields.push('verified_at');
  }

  const canCalculateProfit = missingCalculationFields.length === 0;
  const calculabilityStatus: CalculabilityStatus = canCalculateProfit
    ? 'calculable'
    : 'not_calculable';

  // Hydro miners require explicit pue_overhead_factor to calculate net profit "including cooling"
  const canCalculateNetWithCooling =
    canCalculateProfit &&
    (sanitizedSpec.cooling_type !== 'hydro' ||
      sanitizedSpec.pue_overhead_factor !== undefined);

  return {
    valid: true,
    status: 'accepted',
    calculabilityStatus,
    canCalculateProfit,
    canCalculateNetWithCooling,
    missingCalculationFields,
    rejectionReasons: [],
    sanitizedSpec,
    quarantineEntry: null,
  };
}
