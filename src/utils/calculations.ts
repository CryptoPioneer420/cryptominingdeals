/**
 * Shared Solo-Mining Poisson Kernel & Labels (Phase 1)
 *
 * Profitability calculations live exclusively in `@/core/profitability`.
 */

import { TWO_POW_32, toBaseHashrate } from '@/core/profitability';

export { TWO_POW_32 };

export const normalizeHashrateToHs = toBaseHashrate;

export const ROI_STATIONARY_LABEL = {
  de: 'Stationäre Betriebs-Amortisation ab Inbetriebnahme (ohne Lieferzeit, Zoll oder Schwierigkeitsänderung)',
  en: 'Stationary operating payback from commissioning (excluding delivery time, customs, or difficulty changes)',
} as const;

export const LTC_ONLY_FALLBACK_LABEL = {
  de: 'LTC-only (ohne DOGE Merged-Mining)',
  en: 'LTC-only (excluding DOGE merged mining)',
} as const;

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
 * against the provided live difficulty (no hardcoded fallback difficulty).
 */
export function calculateBtcSoloOdds(
  hashrateHs: number,
  difficulty: number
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
