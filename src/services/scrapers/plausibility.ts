export const PLAUSIBILITY_MIN_RATIO = 0.2; // < 20% of peer median -> outlier
export const PLAUSIBILITY_MAX_RATIO = 3.0; // > 300% of peer median -> outlier
export const OFFER_MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours

export interface PlausibilityCheckResult {
  plausible: boolean;
  reason: 'ok' | 'no_peers' | 'invalid_price' | 'outlier_below_20pct' | 'outlier_above_300pct';
  medianUsd: number | null;
  ratioToMedian: number | null;
}

export function computeMedian(values: readonly number[]): number | null {
  const valid = values
    .filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 1) {
    return valid[mid];
  }
  return (valid[mid - 1] + valid[mid]) / 2;
}

/**
 * Checks whether an offer price (normalized to USD) falls within [20%, 300%]
 * of peer offers' median for the same miner model.
 */
export function evaluatePricePlausibility(
  priceUsd: number,
  peerPricesUsd: readonly number[]
): PlausibilityCheckResult {
  if (typeof priceUsd !== 'number' || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    return {
      plausible: false,
      reason: 'invalid_price',
      medianUsd: null,
      ratioToMedian: null,
    };
  }

  const medianUsd = computeMedian(peerPricesUsd);
  if (medianUsd === null || medianUsd <= 0) {
    return {
      plausible: true,
      reason: 'no_peers',
      medianUsd: null,
      ratioToMedian: null,
    };
  }

  const ratioToMedian = priceUsd / medianUsd;
  if (ratioToMedian < PLAUSIBILITY_MIN_RATIO) {
    return {
      plausible: false,
      reason: 'outlier_below_20pct',
      medianUsd,
      ratioToMedian,
    };
  }
  if (ratioToMedian > PLAUSIBILITY_MAX_RATIO) {
    return {
      plausible: false,
      reason: 'outlier_above_300pct',
      medianUsd,
      ratioToMedian,
    };
  }

  return {
    plausible: true,
    reason: 'ok',
    medianUsd,
    ratioToMedian,
  };
}

export function isOfferStale48h(
  scrapedAtIso: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!scrapedAtIso) return true;
  const ms = Date.parse(scrapedAtIso);
  if (!Number.isFinite(ms)) return true;
  return nowMs - ms > OFFER_MAX_AGE_MS;
}

export function convertOfferPriceToUsd(
  priceAmount: number,
  currency: string,
  fxRates: Partial<Record<string, number>>
): number | null {
  if (typeof priceAmount !== 'number' || !Number.isFinite(priceAmount) || priceAmount <= 0) {
    return null;
  }
  const code = (currency || 'USD').toUpperCase();
  if (code === 'USD') return priceAmount;
  const rate = fxRates[code];
  if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
    // fxRates are base=USD (e.g. EUR = 0.92 => 1 USD = 0.92 EUR => priceUsd = priceEur / 0.92)
    return priceAmount / rate;
  }
  return null;
}
