import type { Currency } from '@/types';

export const TWO_POW_32 = 4294967296;
/**
 * Zcash Equihash (n=200, k=9) Difficulty-1 scaling constant:
 * In Zcash, 1 unit of difficulty corresponds to 2^13 = 8,192 expected solutions per block interval
 * (unlike Bitcoin SHA-256 where 1 difficulty = 2^32 hashes).
 * Formula reference: Zcash PoW Equihash specification & WhatToMine ZEC calculator (api/whattomine 166):
 *   nethash [Sol/s] = (difficulty * 8192) / block_time_sec
 *   coins_per_day = (hashrate_sol_s * 86400 * miner_block_reward_zec) / (difficulty * 8192)
 * Note on Funding Deduction (ZIP-1015 / NU6+):
 *   20% of block subsidy is routed to Lockbox / Community Grants, leaving 80% for miners
 *   (e.g. 1.25 ZEC of 1.5625 ZEC total subsidy at 75s block target, or 0.41666667 ZEC at 25s post-upgrade target).
 */
export const EQUIHASH_DIFFICULTY_FACTOR = 8192;
export const ZEC_NOMINAL_BLOCK_TIME_75S = 75;

export const DEFAULT_ELECTRICITY_COST_USD = 0.08;
export const DEFAULT_POOL_FEE_PCT = 1.5;

export const ORACLE_STALE_AFTER_MS = 30 * 60 * 1000; // 30 minutes
export const ORACLE_EXPIRED_AFTER_MS = 6 * 60 * 60 * 1000; // 6 hours

export type HashrateUnit =
  | 'H/s'
  | 'kH/s'
  | 'MH/s'
  | 'GH/s'
  | 'TH/s'
  | 'PH/s'
  | 'EH/s'
  | 'Sol/s'
  | 'kSol/s'
  | 'MSol/s';

const UNIT_MULTIPLIERS: Readonly<Record<string, number>> = {
  'h/s': 1,
  'sol/s': 1,
  'kh/s': 1e3,
  'ksol/s': 1e3,
  'mh/s': 1e6,
  'msol/s': 1e6,
  'gh/s': 1e9,
  'th/s': 1e12,
  'ph/s': 1e15,
  'eh/s': 1e18,
};

export function toBaseHashrate(value: number, unit: string): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  const key = (unit || '').trim().toLowerCase();
  const mult = UNIT_MULTIPLIERS[key];
  if (!mult) return null;
  return value * mult;
}

export type SnapshotFreshnessStatus = 'fresh' | 'stale' | 'expired' | 'unavailable';

export function evaluateSnapshotFreshness(
  fetchedAtIso: string | null | undefined,
  nowMs: number = Date.now()
): { status: SnapshotFreshnessStatus; ageMs: number | null } {
  if (!fetchedAtIso) {
    return { status: 'unavailable', ageMs: null };
  }
  const fetchedMs = Date.parse(fetchedAtIso);
  if (!Number.isFinite(fetchedMs)) {
    return { status: 'unavailable', ageMs: null };
  }
  const ageMs = Math.max(0, nowMs - fetchedMs);
  if (ageMs > ORACLE_EXPIRED_AFTER_MS) {
    return { status: 'expired', ageMs };
  }
  if (ageMs > ORACLE_STALE_AFTER_MS) {
    return { status: 'stale', ageMs };
  }
  return { status: 'fresh', ageMs };
}

export interface LiveOracleCoinData {
  priceUsd: number | null;
  difficulty: number | null;
  blockReward: number | null;
  blockHeight: number | null;
  blockHash?: string | null;
  source: string;
}

export interface LiveOracleSnapshot {
  snapshotId: string;
  mode: string;
  fetchedAtIso: string;
  sourceUpdatedAtIso: string | null;
  freshnessStatus: string;
  responseSha256: string;
  btc: LiveOracleCoinData;
  ltc: LiveOracleCoinData;
  doge: LiveOracleCoinData;
  zec?: (LiveOracleCoinData & { nethash?: number | null }) | null;
  fxRates: Partial<Record<Currency, number>>;
  fxSource: string | null;
  fxUpdatedAtIso: string | null;
}

export interface ProfitabilityInput {
  algorithm: string;
  hashrateBase: number;
  powerWatts: number;
  electricityPrice: {
    value: number;
    currency: Currency;
  };
  poolFeePct: number;
  pueOverheadFactor: number;
  hardwarePriceUsd?: number | null;
  snapshot: LiveOracleSnapshot | null;
  nowMs?: number;
  ltcOnlyMode?: boolean;
}

export interface ProfitabilityResult {
  status: 'ok' | 'unsupported' | 'unavailable';
  freshness: SnapshotFreshnessStatus;
  calculationMode:
    | 'btc_sha256'
    | 'scrypt_merged_ltc_doge'
    | 'ltc_only_without_doge'
    | 'zec_equihash'
    | 'unsupported'
    | 'unavailable';
  currency: Currency;
  fxRate: number | null;
  coinsPerDay: Record<string, number>;
  revenuePerCoinUsd: Record<string, number>;
  grossRevenueUsdPerDay: number | null;
  netRevenueUsdPerDay: number | null;
  electricityCostUsdPerDay: number | null;
  netProfitUsdPerDay: number | null;
  grossRevenuePerDay: number | null;
  netRevenuePerDay: number | null;
  electricityCostPerDay: number | null;
  netProfitPerDay: number | null;
  breakEvenElectricityUsdPerKwh: number | null;
  breakEvenElectricityPerKwh: number | null;
  roiDays: number | null;
  reason?: string;
}

export function calculateCoinsPerDay(
  hashrateBase: number,
  difficulty: number,
  blockReward: number
): number | null {
  if (
    typeof hashrateBase !== 'number' ||
    !Number.isFinite(hashrateBase) ||
    hashrateBase <= 0 ||
    typeof difficulty !== 'number' ||
    !Number.isFinite(difficulty) ||
    difficulty <= 0 ||
    typeof blockReward !== 'number' ||
    !Number.isFinite(blockReward) ||
    blockReward < 0
  ) {
    return null;
  }

  return (hashrateBase * 86400 * blockReward) / (difficulty * TWO_POW_32);
}

/**
 * Computes Zcash (Equihash 200,9) expected daily miner yield in ZEC.
 * Source: Zcash PoW difficulty scaling (2^13 = 8192 Sol per difficulty-1 unit)
 * verified against WhatToMine Coin #166 (`nethash = difficulty * 8192 / block_time`).
 */
export function calculateEquihashCoinsPerDay(
  hashrateSolPerSec: number,
  difficulty: number,
  minerBlockRewardZec: number
): number | null {
  if (
    typeof hashrateSolPerSec !== 'number' ||
    !Number.isFinite(hashrateSolPerSec) ||
    hashrateSolPerSec <= 0 ||
    typeof difficulty !== 'number' ||
    !Number.isFinite(difficulty) ||
    difficulty <= 0 ||
    typeof minerBlockRewardZec !== 'number' ||
    !Number.isFinite(minerBlockRewardZec) ||
    minerBlockRewardZec < 0
  ) {
    return null;
  }

  return (
    (hashrateSolPerSec * 86400 * minerBlockRewardZec) /
    (difficulty * EQUIHASH_DIFFICULTY_FACTOR)
  );
}

function emptyResult(
  status: 'unsupported' | 'unavailable',
  freshness: SnapshotFreshnessStatus,
  currency: Currency,
  reason: string
): ProfitabilityResult {
  return {
    status,
    freshness,
    calculationMode: status,
    currency,
    fxRate: null,
    coinsPerDay: {},
    revenuePerCoinUsd: {},
    grossRevenueUsdPerDay: null,
    netRevenueUsdPerDay: null,
    electricityCostUsdPerDay: null,
    netProfitUsdPerDay: null,
    grossRevenuePerDay: null,
    netRevenuePerDay: null,
    electricityCostPerDay: null,
    netProfitPerDay: null,
    breakEvenElectricityUsdPerKwh: null,
    breakEvenElectricityPerKwh: null,
    roiDays: null,
    reason,
  };
}

function isCoinDataValid(coin: LiveOracleCoinData | null | undefined): coin is {
  priceUsd: number;
  difficulty: number;
  blockReward: number;
  blockHeight: number | null;
  blockHash?: string | null;
  source: string;
} {
  if (!coin) return false;
  return (
    typeof coin.priceUsd === 'number' &&
    Number.isFinite(coin.priceUsd) &&
    coin.priceUsd > 0 &&
    typeof coin.difficulty === 'number' &&
    Number.isFinite(coin.difficulty) &&
    coin.difficulty > 0 &&
    typeof coin.blockReward === 'number' &&
    Number.isFinite(coin.blockReward) &&
    coin.blockReward >= 0
  );
}

/**
 * Single authoritative profitability calculation kernel.
 * All UI islands, SSR pages, and API routes must use this function.
 */
export function calculateProfitability(input: ProfitabilityInput): ProfitabilityResult {
  const nowMs = input.nowMs ?? Date.now();
  const currency = input.electricityPrice.currency;
  const freshnessEval = evaluateSnapshotFreshness(input.snapshot?.fetchedAtIso, nowMs);

  const normAlgo = (input.algorithm || '').trim().toLowerCase();
  const isSha256 = normAlgo === 'sha-256' || normAlgo === 'sha256';
  const isScrypt = normAlgo === 'scrypt';
  const isEquihash = normAlgo === 'equihash';

  if (!isSha256 && !isScrypt && !isEquihash) {
    return emptyResult(
      'unsupported',
      freshnessEval.status,
      currency,
      `Algorithm '${input.algorithm}' is not supported in the calculator.`
    );
  }

  if (!input.snapshot || freshnessEval.status === 'unavailable' || freshnessEval.status === 'expired') {
    return emptyResult(
      'unavailable',
      freshnessEval.status,
      currency,
      freshnessEval.status === 'expired'
        ? 'Oracle snapshot is older than 6 hours (calculator disabled).'
        : 'Live oracle snapshot is unavailable.'
    );
  }

  if (
    typeof input.hashrateBase !== 'number' ||
    !Number.isFinite(input.hashrateBase) ||
    input.hashrateBase <= 0
  ) {
    return emptyResult('unavailable', freshnessEval.status, currency, 'Invalid hashrateBase.');
  }

  if (
    typeof input.powerWatts !== 'number' ||
    !Number.isFinite(input.powerWatts) ||
    input.powerWatts <= 0
  ) {
    return emptyResult('unavailable', freshnessEval.status, currency, 'Invalid powerWatts.');
  }

  if (
    typeof input.electricityPrice.value !== 'number' ||
    !Number.isFinite(input.electricityPrice.value) ||
    input.electricityPrice.value < 0
  ) {
    return emptyResult('unavailable', freshnessEval.status, currency, 'Invalid electricityPrice.');
  }

  if (
    typeof input.poolFeePct !== 'number' ||
    !Number.isFinite(input.poolFeePct) ||
    input.poolFeePct < 0 ||
    input.poolFeePct >= 100
  ) {
    return emptyResult('unavailable', freshnessEval.status, currency, 'Invalid poolFeePct.');
  }

  if (
    typeof input.pueOverheadFactor !== 'number' ||
    !Number.isFinite(input.pueOverheadFactor) ||
    input.pueOverheadFactor < 0
  ) {
    return emptyResult('unavailable', freshnessEval.status, currency, 'Invalid pueOverheadFactor.');
  }

  const fxRate = currency === 'USD' ? 1 : input.snapshot.fxRates[currency];
  if (typeof fxRate !== 'number' || !Number.isFinite(fxRate) || fxRate <= 0) {
    return emptyResult(
      'unavailable',
      freshnessEval.status,
      currency,
      `Live exchange rate for currency '${currency}' is unavailable.`
    );
  }

  const coinsPerDay: Record<string, number> = {};
  const revenuePerCoinUsd: Record<string, number> = {};
  let grossRevenueUsdPerDay = 0;
  let calculationMode: ProfitabilityResult['calculationMode'] = 'btc_sha256';

  if (isSha256) {
    if (!isCoinDataValid(input.snapshot.btc)) {
      return emptyResult('unavailable', freshnessEval.status, currency, 'BTC oracle data missing.');
    }
    const btcPerDay = calculateCoinsPerDay(
      input.hashrateBase,
      input.snapshot.btc.difficulty,
      input.snapshot.btc.blockReward
    );
    if (btcPerDay === null) {
      return emptyResult('unavailable', freshnessEval.status, currency, 'BTC yield calculation failed.');
    }
    const btcRevUsd = btcPerDay * input.snapshot.btc.priceUsd;
    coinsPerDay.BTC = btcPerDay;
    revenuePerCoinUsd.BTC = btcRevUsd;
    grossRevenueUsdPerDay = btcRevUsd;
    calculationMode = 'btc_sha256';
  } else if (isEquihash) {
    if (!isCoinDataValid(input.snapshot.zec)) {
      return emptyResult(
        'unavailable',
        freshnessEval.status,
        currency,
        'ZEC oracle data missing.'
      );
    }
    const zecPerDay = calculateEquihashCoinsPerDay(
      input.hashrateBase,
      input.snapshot.zec.difficulty,
      input.snapshot.zec.blockReward
    );
    if (zecPerDay === null) {
      return emptyResult(
        'unavailable',
        freshnessEval.status,
        currency,
        'ZEC yield calculation failed.'
      );
    }
    const zecRevUsd = zecPerDay * input.snapshot.zec.priceUsd;
    coinsPerDay.ZEC = zecPerDay;
    revenuePerCoinUsd.ZEC = zecRevUsd;
    grossRevenueUsdPerDay = zecRevUsd;
    calculationMode = 'zec_equihash';
  } else {
    if (!isCoinDataValid(input.snapshot.ltc)) {
      return emptyResult('unavailable', freshnessEval.status, currency, 'LTC oracle data missing.');
    }
    const ltcPerDay = calculateCoinsPerDay(
      input.hashrateBase,
      input.snapshot.ltc.difficulty,
      input.snapshot.ltc.blockReward
    );
    if (ltcPerDay === null) {
      return emptyResult('unavailable', freshnessEval.status, currency, 'LTC yield calculation failed.');
    }
    const ltcRevUsd = ltcPerDay * input.snapshot.ltc.priceUsd;
    coinsPerDay.LTC = ltcPerDay;
    revenuePerCoinUsd.LTC = ltcRevUsd;
    grossRevenueUsdPerDay = ltcRevUsd;

    if (!input.ltcOnlyMode) {
      if (!isCoinDataValid(input.snapshot.doge)) {
        return emptyResult(
          'unavailable',
          freshnessEval.status,
          currency,
          'DOGE merged-mining oracle data missing.'
        );
      }
      const dogePerDay = calculateCoinsPerDay(
        input.hashrateBase,
        input.snapshot.doge.difficulty,
        input.snapshot.doge.blockReward
      );
      if (dogePerDay === null) {
        return emptyResult(
          'unavailable',
          freshnessEval.status,
          currency,
          'DOGE yield calculation failed.'
        );
      }
      const dogeRevUsd = dogePerDay * input.snapshot.doge.priceUsd;
      coinsPerDay.DOGE = dogePerDay;
      revenuePerCoinUsd.DOGE = dogeRevUsd;
      grossRevenueUsdPerDay += dogeRevUsd;
      calculationMode = 'scrypt_merged_ltc_doge';
    } else {
      calculationMode = 'ltc_only_without_doge';
    }
  }

  const netRevenueUsdPerDay = grossRevenueUsdPerDay * (1 - input.poolFeePct / 100);
  const effectiveKwhPerDay = ((input.powerWatts * 24) / 1000) * (1 + input.pueOverheadFactor);
  const electricityRateUsdPerKwh = input.electricityPrice.value / fxRate;
  const electricityCostUsdPerDay = effectiveKwhPerDay * electricityRateUsdPerKwh;
  const netProfitUsdPerDay = netRevenueUsdPerDay - electricityCostUsdPerDay;

  const breakEvenElectricityUsdPerKwh =
    effectiveKwhPerDay > 0 ? netRevenueUsdPerDay / effectiveKwhPerDay : null;

  const hasValidCapex =
    typeof input.hardwarePriceUsd === 'number' &&
    Number.isFinite(input.hardwarePriceUsd) &&
    input.hardwarePriceUsd > 0;

  const roiDays =
    hasValidCapex && netProfitUsdPerDay > 0
      ? (input.hardwarePriceUsd as number) / netProfitUsdPerDay
      : null;

  return {
    status: 'ok',
    freshness: freshnessEval.status,
    calculationMode,
    currency,
    fxRate,
    coinsPerDay,
    revenuePerCoinUsd,
    grossRevenueUsdPerDay,
    netRevenueUsdPerDay,
    electricityCostUsdPerDay,
    netProfitUsdPerDay,
    grossRevenuePerDay: grossRevenueUsdPerDay * fxRate,
    netRevenuePerDay: netRevenueUsdPerDay * fxRate,
    electricityCostPerDay: electricityCostUsdPerDay * fxRate,
    netProfitPerDay: netProfitUsdPerDay * fxRate,
    breakEvenElectricityUsdPerKwh,
    breakEvenElectricityPerKwh:
      breakEvenElectricityUsdPerKwh !== null ? breakEvenElectricityUsdPerKwh * fxRate : null,
    roiDays,
  };
}
