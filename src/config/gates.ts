/**
 * Central Feature, License, Polling, and Publish Gates (Phase 1.5)
 *
 * TOP ARCHITECTURAL DIRECTIVE:
 * Productive locks, evidence gates, and fail-closed rules take absolute precedence
 * over SEO volume or feature expansion. A passed specification check is NOT a
 * live publication or production release approval (PRODUCTION_RELEASE = false).
 */

export type GateStatus = 'FAIL_BLOCKED' | 'PASS_APPROVED';
export type OraclePollingMode = 'OFFLINE_FIXTURE' | 'F03_STANDARD' | 'BUDGET_300S';

export interface PollingContract {
  mode: OraclePollingMode;
  pricePollIntervalSec: number;
  secondaryPricePollIntervalSec: number;
  networkPollIntervalSec: number;
  priceFreshTtlSec: number;
  priceStaleMaxSec: number;
  networkFreshTtlSec: number;
  networkStaleMaxSec: number;
  dogeFreshTtlSec: number;
  dogeStaleMaxSec: number;
  confirmationRoundsRequired: number;
  confirmationRoundIntervalSec: number;
  dailyBudgetCallsMax?: number;
  budgetBreakdown?: {
    slotsPer24h: number;
    callsPerSlot: number;
    scheduledCalls: number;
    retryReserve: number;
    onDemandReserve: number;
    totalMaxCalls: number;
  };
}

export interface CoinProfitLaneFlags {
  coin: string;
  algorithm: string;
  coinSemanticsPass: boolean;
  qualifiedInputsAndFallbacksPass: boolean;
  freshnessPass: boolean;
  licensePass: boolean;
}

function readBoolEnv(key: string, hardDefault = false): boolean {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = metaEnv?.[key] ?? (typeof process !== 'undefined' ? process.env?.[key] : undefined);
    if (raw === undefined) return hardDefault;
    return raw === 'true' || raw === '1';
  } catch {
    return hardDefault;
  }
}

function readStringEnv<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw = metaEnv?.[key] ?? (typeof process !== 'undefined' ? process.env?.[key] : undefined);
    if (raw && (allowed as readonly string[]).includes(raw)) {
      return raw as T;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * 1. Deployment & Publish Separation (Fail-Closed Defaults)
 */
export const PRODUCTION_RELEASE: boolean = readBoolEnv('PRODUCTION_RELEASE', false) && false; // Hard-locked false in Phase 1.5
export const PUBLIC_LIVE_PUBLISH: boolean =
  PRODUCTION_RELEASE && readBoolEnv('PUBLIC_LIVE_PUBLISH', false);
export const PUBLIC_RENDER_VENDOR_LABELS: boolean =
  PRODUCTION_RELEASE && readBoolEnv('PUBLIC_RENDER_VENDOR_LABELS', false);

/**
 * 2. License & Polling Gates
 */
export const LICENSE_GATE: GateStatus = readStringEnv(
  'LICENSE_GATE',
  ['FAIL_BLOCKED', 'PASS_APPROVED'] as const,
  'FAIL_BLOCKED'
);

export const WIDE_SEMANTICS_GATE: GateStatus = readStringEnv(
  'WIDE_SEMANTICS_GATE',
  ['FAIL_BLOCKED', 'PASS_APPROVED'] as const,
  'FAIL_BLOCKED'
);

export const ORACLE_POLLING_MODE: OraclePollingMode = readStringEnv(
  'ORACLE_POLLING_MODE',
  ['OFFLINE_FIXTURE', 'F03_STANDARD', 'BUDGET_300S'] as const,
  'OFFLINE_FIXTURE'
);

/**
 * Exclusive Polling Contracts: F03_STANDARD and BUDGET_300S must NEVER be mixed or run in parallel.
 */
export const POLLING_CONTRACTS: Readonly<Record<OraclePollingMode, PollingContract>> = {
  OFFLINE_FIXTURE: {
    mode: 'OFFLINE_FIXTURE',
    pricePollIntervalSec: 0,
    secondaryPricePollIntervalSec: 0,
    networkPollIntervalSec: 0,
    priceFreshTtlSec: 180,
    priceStaleMaxSec: 600,
    networkFreshTtlSec: 360,
    networkStaleMaxSec: 900,
    dogeFreshTtlSec: 240,
    dogeStaleMaxSec: 600,
    confirmationRoundsRequired: 2,
    confirmationRoundIntervalSec: 180,
  },
  F03_STANDARD: {
    mode: 'F03_STANDARD',
    pricePollIntervalSec: 60,
    secondaryPricePollIntervalSec: 120,
    networkPollIntervalSec: 180,
    priceFreshTtlSec: 180,
    priceStaleMaxSec: 600,
    networkFreshTtlSec: 360,
    networkStaleMaxSec: 900,
    dogeFreshTtlSec: 240,
    dogeStaleMaxSec: 600,
    confirmationRoundsRequired: 2,
    confirmationRoundIntervalSec: 180,
  },
  BUDGET_300S: {
    mode: 'BUDGET_300S',
    pricePollIntervalSec: 300,
    secondaryPricePollIntervalSec: 300,
    networkPollIntervalSec: 300,
    priceFreshTtlSec: 360,
    priceStaleMaxSec: 600,
    networkFreshTtlSec: 360,
    networkStaleMaxSec: 900,
    dogeFreshTtlSec: 360, // Coupled strictly to 300s mode so DOGE is not systematically stale
    dogeStaleMaxSec: 600,
    confirmationRoundsRequired: 2,
    confirmationRoundIntervalSec: 300,
    dailyBudgetCallsMax: 1000,
    budgetBreakdown: {
      slotsPer24h: 288,
      callsPerSlot: 3,
      scheduledCalls: 864, // 288 * 3 = 864
      retryReserve: 100,
      onDemandReserve: 36,
      totalMaxCalls: 1000, // 864 + 100 + 36 = 1000
    },
  },
};

export function getActivePollingContract(
  mode: OraclePollingMode = ORACLE_POLLING_MODE
): PollingContract {
  return POLLING_CONTRACTS[mode];
}

/**
 * Guard that prevents mixing F03_STANDARD and BUDGET_300S or running live polling when LICENSE_GATE is blocked.
 */
export function assertPollingModeCompliance(
  activeModes: OraclePollingMode[],
  licenseGate: GateStatus = LICENSE_GATE
): { allowed: boolean; reason?: string } {
  const uniqueModes = Array.from(new Set(activeModes));
  if (uniqueModes.includes('F03_STANDARD') && uniqueModes.includes('BUDGET_300S')) {
    return {
      allowed: false,
      reason: 'CRITICAL: F03_STANDARD and BUDGET_300S polling modes must never be mixed or run in parallel.',
    };
  }

  const requiresLiveLicense = uniqueModes.some(
    (m) => m === 'F03_STANDARD' || m === 'BUDGET_300S'
  );
  if (requiresLiveLicense && licenseGate === 'FAIL_BLOCKED') {
    return {
      allowed: false,
      reason: 'LICENSE_GATE is FAIL_BLOCKED: Live continuous polling is prohibited until commercial API licensing is approved.',
    };
  }

  return { allowed: true };
}

/**
 * 3. Altcoin Profit Lane Gate (WIDE_SEMANTICS_GATE = 'FAIL_BLOCKED')
 *
 * Mandatory formula:
 * enabled = coinSemanticsPass && qualifiedInputsAndFallbacksPass && freshnessPass && licensePass
 *
 * For ALEO (zkSNARK), ZEC (Equihash), XMR (RandomX), and ALPH (Blake3), these flags are strictly false.
 */
export const BLOCKED_ALTCOIN_COINS = ['ALEO', 'ZEC', 'XMR', 'ALPH'] as const;
export const BLOCKED_ALTCOIN_ALGORITHMS = [
  'zkSNARK',
  'Equihash',
  'RandomX',
  'Blake3',
] as const;

export const COIN_PROFIT_LANE_REGISTRY: Readonly<Record<string, CoinProfitLaneFlags>> = {
  BTC: {
    coin: 'BTC',
    algorithm: 'SHA-256',
    coinSemanticsPass: true,
    qualifiedInputsAndFallbacksPass: true,
    freshnessPass: true,
    licensePass: true, // Allowed in fixture/snapshot calculation lane
  },
  LTC: {
    coin: 'LTC',
    algorithm: 'Scrypt',
    coinSemanticsPass: true,
    qualifiedInputsAndFallbacksPass: true,
    freshnessPass: true,
    licensePass: true,
  },
  DOGE: {
    coin: 'DOGE',
    algorithm: 'Scrypt',
    coinSemanticsPass: true,
    qualifiedInputsAndFallbacksPass: true,
    freshnessPass: true,
    licensePass: true,
  },
  ALEO: {
    coin: 'ALEO',
    algorithm: 'zkSNARK',
    coinSemanticsPass: false,
    qualifiedInputsAndFallbacksPass: false,
    freshnessPass: false,
    licensePass: false,
  },
  ZEC: {
    coin: 'ZEC',
    algorithm: 'Equihash',
    coinSemanticsPass: false,
    qualifiedInputsAndFallbacksPass: false,
    freshnessPass: false,
    licensePass: false,
  },
  XMR: {
    coin: 'XMR',
    algorithm: 'RandomX',
    coinSemanticsPass: false,
    qualifiedInputsAndFallbacksPass: false,
    freshnessPass: false,
    licensePass: false,
  },
  ALPH: {
    coin: 'ALPH',
    algorithm: 'Blake3',
    coinSemanticsPass: false,
    qualifiedInputsAndFallbacksPass: false,
    freshnessPass: false,
    licensePass: false,
  },
};

export function isProfitLaneEnabled(
  coinOrSymbol: string,
  overrides?: Partial<
    Pick<
      CoinProfitLaneFlags,
      'coinSemanticsPass' | 'qualifiedInputsAndFallbacksPass' | 'freshnessPass' | 'licensePass'
    >
  >
): boolean {
  const normalized = (coinOrSymbol || '').trim().toUpperCase();
  if (!normalized) return false;

  // Hard block for ALEO, ZEC, XMR, ALPH regardless of overrides when WIDE_SEMANTICS_GATE is FAIL_BLOCKED
  if (
    (BLOCKED_ALTCOIN_COINS as readonly string[]).includes(normalized) &&
    WIDE_SEMANTICS_GATE === 'FAIL_BLOCKED'
  ) {
    return false;
  }

  const base = COIN_PROFIT_LANE_REGISTRY[normalized];
  if (!base) {
    // Unknown coins fail closed
    return false;
  }

  const coinSemanticsPass = overrides?.coinSemanticsPass ?? base.coinSemanticsPass;
  const qualifiedInputsAndFallbacksPass =
    overrides?.qualifiedInputsAndFallbacksPass ?? base.qualifiedInputsAndFallbacksPass;
  const freshnessPass = overrides?.freshnessPass ?? base.freshnessPass;
  const licensePass = overrides?.licensePass ?? base.licensePass;

  return Boolean(
    coinSemanticsPass && qualifiedInputsAndFallbacksPass && freshnessPass && licensePass
  );
}

export function isAlgorithmProfitLaneEnabled(algorithm: string): boolean {
  const norm = (algorithm || '').trim().toLowerCase();
  if (!norm) return false;

  if (
    norm === 'zksnark' ||
    norm === 'equihash' ||
    norm === 'randomx' ||
    norm === 'blake3'
  ) {
    return false;
  }

  return norm === 'sha-256' || norm === 'scrypt';
}

export const ALTCOIN_PROFIT_DISABLED_NOTICE = {
  de: 'Rentabilitätsberechnung für diesen Algorithmus derzeit deaktiviert (Einheiten- und Orakel-Verifikation ausstehend)',
  en: 'Profitability calculation for this algorithm is currently disabled (unit and oracle verification pending)',
} as const;

export function getStagingRobotsHeaders(): Record<string, string> {
  if (!PUBLIC_LIVE_PUBLISH) {
    return {
      'X-Robots-Tag': 'noindex, nofollow',
    };
  }
  return {};
}

// ============================================================================
// 4. Protected Admin-Preview Gate for Internal UI Audits (Phase 1.6)
// ============================================================================

export const ADMIN_PREVIEW_COOKIE_NAME = 'cmd_admin_preview';
export const DEFAULT_LOCAL_ADMIN_PREVIEW_SECRET = 'cmd-local-audit-2026';

export function getAdminPreviewSecret(): string {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const raw =
      metaEnv?.ADMIN_PREVIEW_SECRET ??
      (typeof process !== 'undefined' ? process.env?.ADMIN_PREVIEW_SECRET : undefined);
    if (raw && raw.trim().length > 0) {
      return raw.trim();
    }
    return DEFAULT_LOCAL_ADMIN_PREVIEW_SECRET;
  } catch {
    return DEFAULT_LOCAL_ADMIN_PREVIEW_SECRET;
  }
}

export interface AdminPreviewEvaluation {
  isAdminPreview: boolean;
  shouldSetCookie: boolean;
  setCookieHeaderValue: string | null;
  robotsTagHeader: string;
}

/**
 * Pure evaluator for the Admin-Preview Guard:
 * - Grants `isAdminPreview = true` if `?admin_preview=<ADMIN_PREVIEW_SECRET>` matches OR `cmd_admin_preview=1` cookie is present.
 * - Keeps `X-Robots-Tag: noindex, nofollow` 100% active even in Admin-Preview mode!
 */
export function evaluateAdminPreviewRequest(params: {
  requestUrl: string;
  cookieHeader?: string | null;
  cookieValue?: string | null;
  configuredSecret?: string;
}): AdminPreviewEvaluation {
  const secret = params.configuredSecret ?? getAdminPreviewSecret();
  let queryMatch = false;

  try {
    const url = new URL(params.requestUrl, 'http://localhost');
    const querySecret = url.searchParams.get('admin_preview');
    if (querySecret && secret && querySecret === secret) {
      queryMatch = true;
    }
  } catch {
    queryMatch = false;
  }

  const hasCookieFromHeader =
    typeof params.cookieHeader === 'string' &&
    params.cookieHeader
      .split(';')
      .map((c) => c.trim())
      .includes(`${ADMIN_PREVIEW_COOKIE_NAME}=1`);

  const hasCookieValue = params.cookieValue === '1' || hasCookieFromHeader;
  const isAdminPreview = queryMatch || hasCookieValue;
  const shouldSetCookie = queryMatch;
  const setCookieHeaderValue = shouldSetCookie
    ? `${ADMIN_PREVIEW_COOKIE_NAME}=1; Path=/; HttpOnly; SameSite=Strict`
    : null;

  return {
    isAdminPreview,
    shouldSetCookie,
    setCookieHeaderValue,
    robotsTagHeader: 'noindex, nofollow',
  };
}
