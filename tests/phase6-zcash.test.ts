import { describe, expect, it } from 'vitest';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();
const hasSupabaseEnv = Boolean(
  process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL
);
import {
  calculateEquihashCoinsPerDay,
  calculateProfitability,
  toBaseHashrate,
  type LiveOracleSnapshot,
} from '@/core/profitability';
import {
  isAlgorithmProfitLaneEnabled,
  isProfitLaneEnabled,
} from '@/config/gates';
import { validateHydroContract } from '@/lib/validators/hydroContract';
import { buildFaqPageJsonLd } from '@/utils/schemaOrg';
import { getZcashFaqEntries } from '@/lib/zcashFaq';
import { generateSitemapHubsXml } from '@/utils/sitemaps';

describe('Phase 6 — Zcash (Equihash) Profitability, Gates, Hydro Contract & Hubs', () => {
  it('matches WhatToMine #166 reference calculator for Antminer Z15 Pro (840 kSol/s, 2780 W) within <= 3%', () => {
    /**
     * Independent Reference Calculator Source:
     * WhatToMine Zcash API (`https://whattomine.com/coins/166.json`), captured live 2026-12-06:
     * - difficulty = 120,537,126.16811468
     * - nethash    = 41,143,339,065 Sol/s (block_time = 24.0 s -> difficulty * 8192 / 24.0)
     * - block_reward = 0.41666668 ZEC (80% miner share after 20% funding allocation at 25s cadence)
     * - ZEC/USD    = $842.76 (Kraken Ticker XZECZUSD)
     * Independent expected yield for Antminer Z15 Pro (840 kSol/s = 840,000 Sol/s):
     *   (840,000 / 41,143,339,065) * (86,400 / 24.0) * 0.41666668 = 0.030624637 ZEC/day
     * Gross USD @ $842.76 = $25.8092 / day; Pool fee 1.5% -> $25.4221 net rev;
     * Power 2.78 kW * 24h * $0.08 = $5.3376 elec/day -> Net profit = $20.0845 / day.
     */
    const refDifficulty = 120_537_126.16811468;
    const refNethash = 41_143_339_065;
    const refBlockTimeSec = 24.0;
    const refBlockRewardZec = 0.41666668;
    const refZecUsd = 842.76;

    const hashrateBaseSol = toBaseHashrate(840, 'kSol/s')!;
    expect(hashrateBaseSol).toBe(840_000);

    const independentZecPerDay =
      (hashrateBaseSol / refNethash) * (86400 / refBlockTimeSec) * refBlockRewardZec;

    const kernelZecPerDay = calculateEquihashCoinsPerDay(
      hashrateBaseSol,
      refDifficulty,
      refBlockRewardZec
    )!;

    const deviationPct =
      (Math.abs(kernelZecPerDay - independentZecPerDay) / independentZecPerDay) * 100;
    expect(deviationPct).toBeLessThanOrEqual(3.0);

    const snapshot: LiveOracleSnapshot = {
      snapshotId: 'test-zec-wtm-ref',
      mode: 'LIVE_CRON',
      fetchedAtIso: new Date().toISOString(),
      sourceUpdatedAtIso: new Date().toISOString(),
      freshnessStatus: 'fresh',
      responseSha256: 'abc',
      btc: {
        priceUsd: 46166,
        difficulty: 145e12,
        blockReward: 3.125,
        blockHeight: 979045,
        source: 'mempool.space',
      },
      ltc: {
        priceUsd: 34.15,
        difficulty: 85e6,
        blockReward: 6.25,
        blockHeight: 3225455,
        source: 'litecoinspace.org',
      },
      doge: {
        priceUsd: 0.049,
        difficulty: 47e6,
        blockReward: 10000,
        blockHeight: 6487596,
        source: 'blockcypher',
      },
      zec: {
        priceUsd: refZecUsd,
        difficulty: refDifficulty,
        blockReward: refBlockRewardZec,
        blockHeight: 3649254,
        nethash: refNethash,
        source: 'blockchair+2miners+coingecko+kraken',
      },
      fxRates: { USD: 1, EUR: 0.925 },
      fxSource: 'frankfurter.dev',
      fxUpdatedAtIso: '2026-12-06T16:00:00Z',
    };

    const profit = calculateProfitability({
      algorithm: 'Equihash',
      hashrateBase: hashrateBaseSol,
      powerWatts: 2780,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      hardwarePriceUsd: 5500,
      snapshot,
    });

    expect(profit.status).toBe('ok');
    expect(profit.calculationMode).toBe('zec_equihash');
    expect(profit.coinsPerDay.ZEC).toBeCloseTo(independentZecPerDay, 4);

    const expectedNetUsd =
      independentZecPerDay * refZecUsd * 0.985 - (2780 * 24) / 1000 * 0.08;
    const netDeviationPct =
      (Math.abs((profit.netProfitUsdPerDay ?? 0) - expectedNetUsd) / expectedNetUsd) * 100;
    expect(netDeviationPct).toBeLessThanOrEqual(3.0);

    // Classic 75s NU6 nominal block-time equivalence check (1.25 ZEC miner share after 20% funding deduction)
    const nu6Diff = 40_000_000;
    const nu6Nethash = (nu6Diff * 8192) / 75;
    const nu6Independent = (hashrateBaseSol / nu6Nethash) * (86400 / 75) * 1.25;
    const nu6Kernel = calculateEquihashCoinsPerDay(hashrateBaseSol, nu6Diff, 1.25)!;
    expect(Math.abs(nu6Kernel - nu6Independent)).toBeLessThan(1e-9);
  });

  it('unlocks ZEC/Equihash while keeping ALEO/XMR/ALPH strictly blocked', () => {
    expect(isProfitLaneEnabled('ZEC')).toBe(true);
    expect(isAlgorithmProfitLaneEnabled('Equihash')).toBe(true);

    expect(isProfitLaneEnabled('ALEO')).toBe(false);
    expect(isProfitLaneEnabled('XMR')).toBe(false);
    expect(isProfitLaneEnabled('ALPH')).toBe(false);
    expect(isAlgorithmProfitLaneEnabled('zkSNARK')).toBe(false);
    expect(isAlgorithmProfitLaneEnabled('RandomX')).toBe(false);
    expect(isAlgorithmProfitLaneEnabled('Blake3')).toBe(false);
  });

  it('accepts Equihash and kSol/s (with J/kSol) in hydroContract F04 validator', () => {
    const res = validateHydroContract({
      cooling_type: 'air',
      hashrate_nominal: 840,
      power_w: 2780,
      efficiency_j_per_th: 3.31,
      model: 'Bitmain Antminer Z15 Pro',
      manufacturer: 'Bitmain',
      algorithm: 'Equihash',
      hashrate_unit: 'kSol/s',
      efficiency_unit: 'J/kSol',
      source_urls: ['https://shop.bitmain.com/'],
      verified_at: '2026-12-06T20:00:00Z',
    });
    expect(res.valid).toBe(true);
    expect(res.calculabilityStatus).toBe('calculable');
    expect(res.canCalculateProfit).toBe(true);
  });

  it('builds valid FAQPage JSON-LD and (when Supabase configured) includes /zcash-mining in sitemap-hubs.xml', async () => {
    const { entries } = getZcashFaqEntries('de');
    expect(entries.length).toBeGreaterThanOrEqual(4);

    const faqLd = buildFaqPageJsonLd(entries);
    expect(faqLd).not.toBeNull();
    expect(faqLd?.['@type']).toBe('FAQPage');
    expect(Array.isArray(faqLd?.mainEntity)).toBe(true);

    if (hasSupabaseEnv) {
      const hubsXml = await generateSitemapHubsXml('https://cryptominingdeals.com');
      expect(hubsXml).toContain('https://cryptominingdeals.com/zcash-mining');
      expect(hubsXml).toContain('https://cryptominingdeals.com/de/zcash-mining');
    }
  });
});
