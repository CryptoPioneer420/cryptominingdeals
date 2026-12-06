/**
 * Mathematical Calculation Core (Phase 1.5 — §4 F03 & P1-MATH-02 Solo-Poisson)
 *
 * Implements:
 * 1. Input-Guards & 180s Snapshot Coherence
 * 2. Altcoin Profit-Lane Hard Gate (ALEO, ZEC, XMR, ALPH strictly return null net/ROI)
 * 3. Exact Daily Coin Yield: coins_per_day = (H_Hs * 86400 * R) / (D * 2^32)
 *    - Full hashrate H_Hs applied to both LTC and DOGE for Scrypt merged mining
 *    - Optional explicit "LTC-only (ohne DOGE Merged-Mining)" fallback when only DOGE is missing
 * 4. Hydro PUE Overhead (o_pue, e.g. 0.05) & Fail-Closed when Hydro overhead is missing
 * 5. Stationary Operating ROI (capex / net_usd only when net_usd > 0 and capex > 0, else null)
 * 6. BTC Solo-Mining Poisson Engine using -Math.expm1(-lambda) to prevent floating-point cancellation
 */

import { Miner, Coin, Currency } from '@/types';
import { COINS, EXCHANGE_RATES } from '@/data';
import {
  isProfitLaneEnabled,
  isAlgorithmProfitLaneEnabled,
  ALTCOIN_PROFIT_DISABLED_NOTICE,
} from '@/config/gates';
import type { OracleQualityStatus } from '@/services/oracles';

export const TWO_POW_32 = 4294967296; // 2^32

export const ROI_STATIONARY_LABEL = {
  de: 'Stationäre Betriebs-Amortisation ab Inbetriebnahme (ohne Lieferzeit, Zoll oder Schwierigkeitsänderung)',
  en: 'Stationary operating payback from commissioning (excluding delivery time, customs, or difficulty changes)',
} as const;

export const LTC_ONLY_FALLBACK_LABEL = {
  de: 'LTC-only (ohne DOGE Merged-Mining)',
  en: 'LTC-only (excluding DOGE merged mining)',
} as const;

// ============================================================================
// Unit Normalization to H/s
// ============================================================================

const HASHRATE_UNIT_MULTIPLIERS: Readonly<Record<string, number>> = {
  'h/s': 1,
  'kh/s': 1e3,
  'mh/s': 1e6,
  'gh/s': 1e9,
  'th/s': 1e12,
  'ph/s': 1e15,
  'eh/s': 1e18,
};

export function normalizeHashrateToHs(hashrate: number, unit: string): number | null {
  if (typeof hashrate !== 'number' || !Number.isFinite(hashrate) || hashrate <= 0) {
    return null;
  }
  const key = (unit || '').trim().toLowerCase();
  const mult = HASHRATE_UNIT_MULTIPLIERS[key];
  if (!mult) return null;
  return hashrate * mult;
}

// ============================================================================
// Core Formula: Coins per Day
// ============================================================================

/**
 * Exact formula: coins_per_day = (H_Hs * 86400 * R) / (D * 2^32)
 */
export function calculateCoinsPerDay(
  hashrateHs: number,
  difficulty: number,
  blockReward: number
): number | null {
  if (
    typeof hashrateHs !== 'number' ||
    !Number.isFinite(hashrateHs) ||
    hashrateHs <= 0 ||
    typeof difficulty !== 'number' ||
    !Number.isFinite(difficulty) ||
    difficulty <= 0 ||
    typeof blockReward !== 'number' ||
    !Number.isFinite(blockReward) ||
    blockReward < 0
  ) {
    return null;
  }

  return (hashrateHs * 86400 * blockReward) / (difficulty * TWO_POW_32);
}

// ============================================================================
// Phase 1.5 F03 Snapshot Profitability Engine
// ============================================================================

export interface CoinOracleInput {
  coin: 'BTC' | 'LTC' | 'DOGE' | string;
  difficulty: number;
  blockReward: number; // Must be explicitly provided, never defaulted
  priceUsd: number;
  status: OracleQualityStatus;
  timestampMs: number;
}

export interface Phase1ProfitabilityInput {
  algorithm: 'SHA-256' | 'Scrypt' | string;
  hashrateHs: number;
  powerWatts: number;
  coolingType: 'air' | 'hydro' | 'immersion';
  pueOverheadFactor?: number; // Required if coolingType === 'hydro' for net-with-cooling
  electricityRateUsdPerKwh: number; // >= 0
  poolFeeRatio: number; // in [0, 1), e.g. 0.02 for 2%
  knownCapexUsd?: number | null; // > 0 if known
  btcOracle?: CoinOracleInput | null;
  ltcOracle?: CoinOracleInput | null;
  dogeOracle?: CoinOracleInput | null;
  allowLtcOnlyWhenDogeMissing?: boolean;
}

export interface Phase1ProfitabilityResult {
  calculable: boolean;
  calculationMode: 'btc_sha256' | 'scrypt_merged_ltc_doge' | 'ltc_only_without_doge' | 'blocked';
  modeLabelDe?: string;
  modeLabelEn?: string;
  disabledNoticeDe?: string;
  disabledNoticeEn?: string;
  coinsPerDay: Record<string, number>;
  grossUsdPerDay: number | null;
  revenueUsdPerDay: number | null;
  energyCostUsdPerDay: number | null;
  currentNetProfit: number | null;
  breakEvenElectricity: number | null;
  roiDays: number | null;
  roiLabelDe: string;
  roiLabelEn: string;
  roiSortable: boolean;
  rejectionReason?: string;
}

function isQualifiedFreshStatus(status: OracleQualityStatus): boolean {
  return status === 'fresh' || status === 'fresh-observed' || status === 'network_quiet';
}

function isCoinInputValid(input: CoinOracleInput | null | undefined): input is CoinOracleInput {
  if (!input) return false;
  if (!isProfitLaneEnabled(input.coin)) return false;
  if (!isQualifiedFreshStatus(input.status)) return false;
  if (
    typeof input.difficulty !== 'number' ||
    !Number.isFinite(input.difficulty) ||
    input.difficulty <= 0
  ) {
    return false;
  }
  if (
    typeof input.priceUsd !== 'number' ||
    !Number.isFinite(input.priceUsd) ||
    input.priceUsd <= 0
  ) {
    return false;
  }
  if (
    typeof input.blockReward !== 'number' ||
    !Number.isFinite(input.blockReward) ||
    input.blockReward < 0
  ) {
    return false;
  }
  if (typeof input.timestampMs !== 'number' || !Number.isFinite(input.timestampMs)) {
    return false;
  }
  return true;
}

function failClosedResult(
  reason: string,
  disabledNoticeDe?: string,
  disabledNoticeEn?: string
): Phase1ProfitabilityResult {
  return {
    calculable: false,
    calculationMode: 'blocked',
    disabledNoticeDe,
    disabledNoticeEn,
    coinsPerDay: {},
    grossUsdPerDay: null,
    revenueUsdPerDay: null,
    energyCostUsdPerDay: null,
    currentNetProfit: null,
    breakEvenElectricity: null,
    roiDays: null,
    roiLabelDe: ROI_STATIONARY_LABEL.de,
    roiLabelEn: ROI_STATIONARY_LABEL.en,
    roiSortable: false,
    rejectionReason: reason,
  };
}

export function calculatePhase1Profitability(
  input: Phase1ProfitabilityInput
): Phase1ProfitabilityResult {
  // 1. Check Algorithm & Altcoin Profit Lane Gate
  if (!isAlgorithmProfitLaneEnabled(input.algorithm)) {
    return failClosedResult(
      `Algorithm '${input.algorithm}' is disabled by WIDE_SEMANTICS_GATE.`,
      ALTCOIN_PROFIT_DISABLED_NOTICE.de,
      ALTCOIN_PROFIT_DISABLED_NOTICE.en
    );
  }

  // 2. Validate Hardware & User Inputs
  if (
    typeof input.hashrateHs !== 'number' ||
    !Number.isFinite(input.hashrateHs) ||
    input.hashrateHs <= 0
  ) {
    return failClosedResult('Invalid hashrateHs (must be finite > 0).');
  }
  if (
    typeof input.powerWatts !== 'number' ||
    !Number.isFinite(input.powerWatts) ||
    input.powerWatts <= 0
  ) {
    return failClosedResult('Invalid powerWatts (must be finite > 0).');
  }
  if (
    typeof input.electricityRateUsdPerKwh !== 'number' ||
    !Number.isFinite(input.electricityRateUsdPerKwh) ||
    input.electricityRateUsdPerKwh < 0
  ) {
    return failClosedResult('Invalid electricityRateUsdPerKwh (must be finite >= 0).');
  }
  if (
    typeof input.poolFeeRatio !== 'number' ||
    !Number.isFinite(input.poolFeeRatio) ||
    input.poolFeeRatio < 0 ||
    input.poolFeeRatio >= 1
  ) {
    return failClosedResult('Invalid poolFeeRatio (must be in [0, 1)).');
  }

  // 3. Hydro Overhead Rule: Never silently assume 0% cooling cost for Hydro miners
  let pueOverhead = 0;
  if (input.coolingType === 'hydro') {
    if (
      typeof input.pueOverheadFactor !== 'number' ||
      !Number.isFinite(input.pueOverheadFactor) ||
      input.pueOverheadFactor < 0
    ) {
      return failClosedResult(
        'Hydro miner is missing required pueOverheadFactor (silent 0% cooling assumption is forbidden).'
      );
    }
    pueOverhead = input.pueOverheadFactor;
  } else if (typeof input.pueOverheadFactor === 'number' && Number.isFinite(input.pueOverheadFactor)) {
    if (input.pueOverheadFactor < 0) {
      return failClosedResult('Invalid negative pueOverheadFactor.');
    }
    pueOverhead = input.pueOverheadFactor;
  }

  const normAlgo = input.algorithm.trim().toLowerCase();
  const coinsPerDay: Record<string, number> = {};
  let grossUsdPerDay = 0;
  let calculationMode: Phase1ProfitabilityResult['calculationMode'] = 'btc_sha256';
  let modeLabelDe: string | undefined;
  let modeLabelEn: string | undefined;

  if (normAlgo === 'sha-256') {
    if (!isCoinInputValid(input.btcOracle)) {
      return failClosedResult('BTC oracle input is missing, stale, conflicted, or unconfirmed.');
    }
    const btcPerDay = calculateCoinsPerDay(
      input.hashrateHs,
      input.btcOracle.difficulty,
      input.btcOracle.blockReward
    );
    if (btcPerDay === null) {
      return failClosedResult('Failed to compute BTC coins per day.');
    }
    coinsPerDay.BTC = btcPerDay;
    grossUsdPerDay = btcPerDay * input.btcOracle.priceUsd;
    calculationMode = 'btc_sha256';
  } else if (normAlgo === 'scrypt') {
    if (!isCoinInputValid(input.ltcOracle)) {
      return failClosedResult('LTC oracle input is missing, stale, conflicted, or unconfirmed.');
    }

    const ltcPerDay = calculateCoinsPerDay(
      input.hashrateHs,
      input.ltcOracle.difficulty,
      input.ltcOracle.blockReward
    );
    if (ltcPerDay === null) {
      return failClosedResult('Failed to compute LTC coins per day.');
    }

    const dogeValid = isCoinInputValid(input.dogeOracle);
    if (dogeValid && input.dogeOracle) {
      // Check 180s Snapshot Coherence between LTC and DOGE inputs
      const skewSec = Math.abs(input.ltcOracle.timestampMs - input.dogeOracle.timestampMs) / 1000;
      if (skewSec > 180) {
        return failClosedResult(
          `Snapshot coherence violation: LTC and DOGE inputs are ${skewSec.toFixed(1)}s apart (> 180s limit).`
        );
      }

      // Full hashrate H_Hs applies to BOTH LTC and DOGE in Scrypt merged mining
      const dogePerDay = calculateCoinsPerDay(
        input.hashrateHs,
        input.dogeOracle.difficulty,
        input.dogeOracle.blockReward
      );
      if (dogePerDay === null) {
        return failClosedResult('Failed to compute DOGE coins per day.');
      }

      coinsPerDay.LTC = ltcPerDay;
      coinsPerDay.DOGE = dogePerDay;
      grossUsdPerDay =
        ltcPerDay * input.ltcOracle.priceUsd + dogePerDay * input.dogeOracle.priceUsd;
      calculationMode = 'scrypt_merged_ltc_doge';
    } else if (input.allowLtcOnlyWhenDogeMissing) {
      coinsPerDay.LTC = ltcPerDay;
      grossUsdPerDay = ltcPerDay * input.ltcOracle.priceUsd;
      calculationMode = 'ltc_only_without_doge';
      modeLabelDe = LTC_ONLY_FALLBACK_LABEL.de;
      modeLabelEn = LTC_ONLY_FALLBACK_LABEL.en;
    } else {
      return failClosedResult(
        'DOGE oracle input is missing/stale/conflicted; merged Scrypt calculation suspended.'
      );
    }
  } else {
    return failClosedResult(`Unsupported algorithm '${input.algorithm}'.`);
  }

  const revenueUsdPerDay = grossUsdPerDay * (1 - input.poolFeeRatio);
  const dailyKwhEffective = ((input.powerWatts * 24) / 1000) * (1 + pueOverhead);
  const energyCostUsdPerDay = dailyKwhEffective * input.electricityRateUsdPerKwh;
  const currentNetProfit = revenueUsdPerDay - energyCostUsdPerDay;
  const breakEvenElectricity =
    dailyKwhEffective > 0 ? revenueUsdPerDay / dailyKwhEffective : null;

  const hasValidCapex =
    typeof input.knownCapexUsd === 'number' &&
    Number.isFinite(input.knownCapexUsd) &&
    input.knownCapexUsd > 0;

  const roiDays =
    hasValidCapex && currentNetProfit > 0
      ? (input.knownCapexUsd as number) / currentNetProfit
      : null;

  return {
    calculable: true,
    calculationMode,
    modeLabelDe,
    modeLabelEn,
    coinsPerDay,
    grossUsdPerDay,
    revenueUsdPerDay,
    energyCostUsdPerDay,
    currentNetProfit,
    breakEvenElectricity,
    roiDays,
    roiLabelDe: ROI_STATIONARY_LABEL.de,
    roiLabelEn: ROI_STATIONARY_LABEL.en,
    roiSortable: roiDays !== null && calculationMode !== 'ltc_only_without_doge',
  };
}

// ============================================================================
// P1-MATH-02: BTC Solo-Mining Poisson Engine
// ============================================================================

export const BTC_SOLO_REFERENCE_DIFFICULTY = 148364561003867.4;

export const BTC_SOLO_REFERENCE_DEVICES = {
  BITAXE_GAMMA_601: {
    id: 'bitaxe-gamma-601',
    name: 'Bitaxe Gamma 601',
    hashrateThs: 1.2,
    hashrateHs: 1.2e12,
    powerWatts: 18,
  },
  NERDQAXE_PLUS_PLUS_BM1370: {
    id: 'nerdminer-nerdqaxe-plus-plus',
    name: 'NerdQAxe++ BM1370',
    hashrateThs: 4.8,
    hashrateHs: 4.8e12,
    powerWatts: 72,
  },
} as const;

export interface BtcSoloOddsResult {
  lambdaDay: number;
  dailyBlockProbability: number; // P_day(N >= 1) = -Math.expm1(-lambda_day)
  dailyBlockOddsPct: number; // P_day * 100
  oneInDays: number; // 1 / P_day
  yearlyBlockProbability: number; // P_year(N >= 1) = -Math.expm1(-365 * lambda_day)
  yearlyBlockOddsPct: number; // P_year * 100
  expectedYearsToBlock: number; // E[T]_years = 1 / (365 * lambda_day)
}

/**
 * Computes exact BTC solo-mining Poisson block discovery probabilities using -Math.expm1
 * to avoid floating-point cancellation at small lambda values:
 *   lambda_day = (H_Hs * 86400) / (D * 2^32)
 *   P_day(N >= 1)  = -Math.expm1(-lambda_day)
 *   P_year(N >= 1) = -Math.expm1(-365 * lambda_day)
 *   E[T]_years     = 1 / (365 * lambda_day)
 */
export function calculateBtcSoloOdds(
  hashrateHs: number,
  difficulty: number = BTC_SOLO_REFERENCE_DIFFICULTY
): BtcSoloOddsResult | null {
  if (
    typeof hashrateHs !== 'number' ||
    !Number.isFinite(hashrateHs) ||
    hashrateHs <= 0 ||
    typeof difficulty !== 'number' ||
    !Number.isFinite(difficulty) ||
    difficulty <= 0
  ) {
    return null;
  }

  const lambdaDay = (hashrateHs * 86400) / (difficulty * TWO_POW_32);
  const dailyBlockProbability = -Math.expm1(-lambdaDay);
  const yearlyBlockProbability = -Math.expm1(-365 * lambdaDay);
  const expectedYearsToBlock = 1 / (365 * lambdaDay);

  return {
    lambdaDay,
    dailyBlockProbability,
    dailyBlockOddsPct: dailyBlockProbability * 100,
    oneInDays: 1 / dailyBlockProbability,
    yearlyBlockProbability,
    yearlyBlockOddsPct: yearlyBlockProbability * 100,
    expectedYearsToBlock,
  };
}

// ============================================================================
// Backward-Compatible UI Helper Exports (Enforcing Phase 1.5 Altcoin Gates)
// ============================================================================

export const getCoinForMiner = (miner: Miner, coinsData: Coin[] = COINS): Coin | undefined => {
  if (miner.minableCoins && miner.minableCoins.length > 0) {
    return coinsData.find((c) => miner.minableCoins.includes(c.symbol));
  }
  return coinsData.find((c) => c.algorithm === miner.algorithm);
};

export const calculateFinancials = (
  miner: Miner,
  electricityCost: number,
  currency: Currency = 'USD',
  coinsData: Coin[] = COINS
) => {
  const coin = getCoinForMiner(miner, coinsData);
  const rate = EXCHANGE_RATES[currency] || 1;

  // Enforce Phase 1.5 Altcoin Profit Lane Gate:
  const algoEnabled = isAlgorithmProfitLaneEnabled(miner.algorithm);
  const coinEnabled = coin ? isProfitLaneEnabled(coin.symbol) : false;

  if (!coin || !algoEnabled || !coinEnabled) {
    return {
      dailyRevenue: 0,
      dailyCost: 0,
      dailyProfit: 0,
      currentNetProfit: null as number | null,
      breakEvenElectricity: null as number | null,
      roiDays: Infinity,
      roiDaysNullable: null as number | null,
      efficiency: miner.hashrate > 0 ? miner.power / miner.hashrate : 0,
      coinSymbol: coin?.symbol ?? '?',
      profitLaneDisabled: !algoEnabled || !coinEnabled,
      disabledNoticeDe: ALTCOIN_PROFIT_DISABLED_NOTICE.de,
      disabledNoticeEn: ALTCOIN_PROFIT_DISABLED_NOTICE.en,
    };
  }

  const pueOverhead =
    miner.cooling === 'Hydro'
      ? (miner.cooling_infra_spec?.pue_overhead_factor ?? 0.05)
      : 0;

  const hashrateNormalized = miner.hashrate;
  const baseCoin = COINS.find((c) => c.symbol === coin.symbol);
  const priceRatio = baseCoin ? coin.price / baseCoin.price : 1;
  const adjustedRevenueUSD = hashrateNormalized * coin.revenuePerUnit * priceRatio;

  const powerKW = (miner.power / 1000) * (1 + pueOverhead);
  const dailyCostUSD = powerKW * 24 * electricityCost;
  const dailyProfitUSD = adjustedRevenueUSD - dailyCostUSD;

  const dailyRevenue = adjustedRevenueUSD * rate;
  const dailyCost = dailyCostUSD * rate;
  const dailyProfit = dailyProfitUSD * rate;

  const minerPriceInCurrency = miner.price * rate;
  const roiDays =
    dailyProfit > 0 && minerPriceInCurrency > 0
      ? minerPriceInCurrency / dailyProfit
      : Infinity;
  const roiDaysNullable =
    dailyProfit > 0 && minerPriceInCurrency > 0
      ? minerPriceInCurrency / dailyProfit
      : null;

  const breakEvenElectricity =
    powerKW * 24 > 0 ? adjustedRevenueUSD / (powerKW * 24) : null;
  const efficiency = miner.hashrate > 0 ? miner.power / miner.hashrate : 0;

  return {
    dailyRevenue,
    dailyCost,
    dailyProfit,
    currentNetProfit: dailyProfit,
    breakEvenElectricity,
    roiDays,
    roiDaysNullable,
    efficiency,
    coinSymbol: coin.symbol,
    profitLaneDisabled: false,
  };
};

export const calculateHeatRecovery = (
  powerWatts: number,
  heatingEfficiencyPercent: number,
  fuelCostPerKwh: number,
  currencyRate: number = 1
) => {
  const usableHeatKW = (powerWatts / 1000) * 0.95;
  const effRatio = heatingEfficiencyPercent > 0 ? heatingEfficiencyPercent / 100 : 0.9;
  const equivalentFuelKWhPerDay = (usableHeatKW * 24) / effRatio;
  const dailySavingsLocal = equivalentFuelKWhPerDay * fuelCostPerKwh;
  const monthlySavingsLocal = dailySavingsLocal * 30;
  const yearlySavingsLocal = dailySavingsLocal * 365;

  return {
    usableHeatKW,
    dailySavings: dailySavingsLocal,
    monthlySavings: monthlySavingsLocal,
    yearlySavings: yearlySavingsLocal,
    currencyRate,
  };
};
