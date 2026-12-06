import { describe, it, expect } from 'vitest';
import {
  calculateProfitability,
  toBaseHashrate,
  evaluateSnapshotFreshness,
  ORACLE_STALE_AFTER_MS,
  ORACLE_EXPIRED_AFTER_MS,
  type LiveOracleSnapshot,
} from '../src/core/profitability';

const NOW_MS = Date.parse('2026-12-06T12:00:00.000Z');

const TEST_SNAPSHOT: LiveOracleSnapshot = {
  snapshotId: 'test-snapshot-01',
  mode: 'LIVE_CRON',
  fetchedAtIso: new Date(NOW_MS - 60_000).toISOString(), // 1 minute old (fresh)
  sourceUpdatedAtIso: new Date(NOW_MS - 60_000).toISOString(),
  freshnessStatus: 'fresh',
  responseSha256: 'test-sha',
  btc: {
    priceUsd: 90_000,
    difficulty: 100_000_000_000_000, // 1e14
    blockReward: 3.125,
    blockHeight: 930_000,
    blockHash: '0000000000000000000test',
    source: 'mempool.space+coingecko',
  },
  ltc: {
    priceUsd: 100,
    difficulty: 50_000_000, // 5e7
    blockReward: 6.25,
    blockHeight: 2_850_000,
    source: 'litecoinspace+coingecko',
  },
  doge: {
    priceUsd: 0.25,
    difficulty: 40_000_000, // 4e7
    blockReward: 10_000,
    blockHeight: 6_500_000,
    blockHash: 'dogetesthash',
    source: 'blockcypher_bits+coingecko',
  },
  fxRates: {
    USD: 1,
    EUR: 0.9,
    GBP: 0.8,
    CNY: 7.2,
  },
  fxSource: 'frankfurter.dev',
  fxUpdatedAtIso: '2026-12-06T00:00:00.000Z',
};

describe('Phase 1 Single Profitability Core (src/core/profitability.ts)', () => {
  it('1. SHA-256 Miner (Antminer S21 Pro: 234 TH/s, 3510 W) matches hand-calculated values', () => {
    // Hand calculation:
    // H = 234 * 10^12 H/s = 2.34e14 H/s
    // BTC/day = (2.34e14 * 86400 * 3.125) / (1e14 * 4294967296)
    //         = 6.318e19 / 4.294967296e23 = 0.00014710240072004248 BTC/day
    // Gross USD/day = 0.00014710240072004248 * 90000 = 13.239216064803824 USD
    // Net Revenue USD/day (1.5% pool fee) = 13.239216064803824 * 0.985 = 13.040627823831767 USD
    // kWh/day = (3510 * 24 / 1000) * (1 + 0) = 84.24 kWh/day
    // Electricity cost @ $0.08/kWh = 84.24 * 0.08 = 6.7392 USD/day
    // Net Profit USD/day = 13.040627823831767 - 6.7392 = 6.301427823831767 USD/day
    // Break-even USD/kWh = 13.040627823831767 / 84.24 = 0.15480327426201053 $/kWh
    // ROI days @ $4500 = 4500 / 6.301427823831767 = 714.1238683938995 days
    const hashrateBase = toBaseHashrate(234, 'TH/s')!;
    expect(hashrateBase).toBe(234e12);

    const res = calculateProfitability({
      algorithm: 'SHA-256',
      hashrateBase,
      powerWatts: 3510,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      hardwarePriceUsd: 4500,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });

    expect(res.status).toBe('ok');
    expect(res.calculationMode).toBe('btc_sha256');
    expect(res.coinsPerDay.BTC).toBeCloseTo(0.00014710240066051483, 12);
    expect(res.grossRevenueUsdPerDay).toBeCloseTo(13.239216059446335, 8);
    expect(res.netRevenueUsdPerDay).toBeCloseTo(13.04062781855464, 8);
    expect(res.electricityCostUsdPerDay).toBeCloseTo(6.7392, 8);
    expect(res.netProfitUsdPerDay).toBeCloseTo(6.30142781855464, 8);
    expect(res.breakEvenElectricityUsdPerKwh).toBeCloseTo(0.15480327419936657, 8);
    expect(res.roiDays).toBeCloseTo(714.1238667766198, 6);
  });

  it('2. Scrypt Miner in GH/s (Antminer L9: 17 GH/s, 3570 W) matches hand-calculated merged LTC+DOGE values', () => {
    // Hand calculation:
    // H = 17 * 10^9 H/s = 1.7e10 H/s
    // LTC/day = (1.7e10 * 86400 * 6.25) / (5e7 * 4294967296)
    //         = 9.18e15 / 2.147483648e17 = 0.04274770616144247 LTC/day -> * $100 = $4.274770616144247
    // DOGE/day = (1.7e10 * 86400 * 10000) / (4e7 * 4294967296)
    //          = 1.4688e19 / 1.7179869184e17 = 85.49541232288494 DOGE/day -> * $0.25 = $21.373853080721235
    // Gross USD/day = 4.274770616144247 + 21.373853080721235 = 25.64862369686548 USD/day
    // Net Revenue USD/day (1.5% pool fee) = 25.64862369686548 * 0.985 = 25.263894341412497 USD/day
    // kWh/day = 3570 * 24 / 1000 = 85.68 kWh/day -> * $0.08 = 6.8544 USD/day
    // Net Profit USD/day = 25.263894341412497 - 6.8544 = 18.409494341412497 USD/day
    // Break-even USD/kWh = 25.263894341412497 / 85.68 = 0.29486337933487976 $/kWh
    // Hardware price null -> roiDays = null
    const hashrateBase = toBaseHashrate(17, 'GH/s')!;
    expect(hashrateBase).toBe(17e9);

    const res = calculateProfitability({
      algorithm: 'Scrypt',
      hashrateBase,
      powerWatts: 3570,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      hardwarePriceUsd: null,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });

    expect(res.status).toBe('ok');
    expect(res.calculationMode).toBe('scrypt_merged_ltc_doge');
    expect(res.coinsPerDay.LTC).toBeCloseTo(0.042747706174850464, 10);
    expect(res.coinsPerDay.DOGE).toBeCloseTo(85.49541234970093, 8);
    expect(res.grossRevenueUsdPerDay).toBeCloseTo(25.64862370491028, 8);
    expect(res.netRevenueUsdPerDay).toBeCloseTo(25.263894349336624, 8);
    expect(res.electricityCostUsdPerDay).toBeCloseTo(6.8544, 8);
    expect(res.netProfitUsdPerDay).toBeCloseTo(18.409494349336622, 8);
    expect(res.breakEvenElectricityUsdPerKwh).toBeCloseTo(0.29486337942736485, 8);
    expect(res.roiDays).toBeNull();
  });

  it('3. Scrypt Miner in MH/s (Antminer L7: 9500 MH/s, 3425 W) and 1000x unit equivalence test (17 GH/s === 17000 MH/s)', () => {
    // Hand calculation for 9500 MH/s = 9.5e9 H/s (exact 9.5 / 17 ratio of L9 revenue):
    // LTC/day = (9.5e9 * 86400 * 6.25) / (5e7 * 4294967296) = 0.02388842403139432 LTC -> $2.388842403139432
    // DOGE/day = (9.5e9 * 86400 * 10000) / (4e7 * 4294967296) = 47.77684806278864 DOGE -> $11.94421201569716
    // Gross USD/day = 14.333054418836592 USD/day
    // Net Revenue USD/day (1.5% fee) = 14.333054418836592 * 0.985 = 14.118058602554043 USD/day
    // kWh/day = 3425 * 24 / 1000 = 82.2 kWh/day -> * $0.08 = 6.576 USD/day
    // Net Profit USD/day = 14.118058602554043 - 6.576 = 7.542058602554043 USD/day
    const l7Base = toBaseHashrate(9500, 'MH/s')!;
    expect(l7Base).toBe(9.5e9);

    const l7Res = calculateProfitability({
      algorithm: 'Scrypt',
      hashrateBase: l7Base,
      powerWatts: 3425,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });

    expect(l7Res.status).toBe('ok');
    expect(l7Res.grossRevenueUsdPerDay).toBeCloseTo(14.333054418836592, 8);
    expect(l7Res.electricityCostUsdPerDay).toBeCloseTo(6.576, 8);
    expect(l7Res.netProfitUsdPerDay).toBeCloseTo(7.542058602554043, 8);

    // Explicit Factor-1000 Regression Guard: 17 GH/s must yield identical gross & net revenue to 17000 MH/s
    const ghBase = toBaseHashrate(17, 'GH/s')!;
    const mhBase = toBaseHashrate(17_000, 'MH/s')!;
    expect(ghBase).toBe(mhBase);

    const asGh = calculateProfitability({
      algorithm: 'Scrypt',
      hashrateBase: ghBase,
      powerWatts: 3570,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });
    const asMh = calculateProfitability({
      algorithm: 'Scrypt',
      hashrateBase: mhBase,
      powerWatts: 3570,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });

    expect(asGh.grossRevenueUsdPerDay).toBe(asMh.grossRevenueUsdPerDay);
    expect(asGh.netProfitUsdPerDay).toBe(asMh.netProfitUsdPerDay);
  });

  it('4. Hydro Miner (Antminer S21e XP Hyd 3U: 860 TH/s, 11180 W) applies 5% PUE overhead exactly ONCE', () => {
    // Hand calculation:
    // H = 860 * 10^12 H/s = 8.6e14 H/s
    // BTC/day = (8.6e14 * 86400 * 3.125) / (1e14 * 4294967296) = 0.0005406327505099853 BTC/day
    // Gross USD/day = 0.0005406327505099853 * 90000 = 48.65694754589868 USD/day
    // Net Revenue USD/day (1.5% fee) = 48.65694754589868 * 0.985 = 47.9270933327102 USD/day
    // Base kWh/day = 11180 * 24 / 1000 = 268.32 kWh/day
    // Effective kWh/day with PUE +5% applied ONCE = 268.32 * 1.05 = 281.736 kWh/day
    // Electricity cost @ $0.08/kWh = 281.736 * 0.08 = 22.53888 USD/day (NOT 23.665824 from double PUE)
    // Net Profit USD/day = 47.9270933327102 - 22.53888 = 25.3882133327102 USD/day
    // Break-even USD/kWh = 47.9270933327102 / 281.736 = 0.17011348685546116 $/kWh
    // In EUR (fxRate 0.9): Net Profit EUR/day = 25.3882133327102 * 0.9 = 22.84939199943918 EUR/day
    const hydroBase = toBaseHashrate(860, 'TH/s')!;
    const resUsd = calculateProfitability({
      algorithm: 'SHA-256',
      hashrateBase: hydroBase,
      powerWatts: 11180,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0.05,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });

    expect(resUsd.status).toBe('ok');
    expect(resUsd.electricityCostUsdPerDay).toBeCloseTo(22.53888, 8);
    expect(resUsd.netProfitUsdPerDay).toBeCloseTo(25.38821369212389, 8);
    expect(resUsd.breakEvenElectricityUsdPerKwh).toBeCloseTo(0.17011348813117205, 8);

    // Same effective electricity rate in EUR: 0.08 * 0.9 = 0.072 EUR/kWh
    const resEur = calculateProfitability({
      algorithm: 'SHA-256',
      hashrateBase: hydroBase,
      powerWatts: 11180,
      electricityPrice: { value: 0.072, currency: 'EUR' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0.05,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });

    expect(resEur.status).toBe('ok');
    expect(resEur.fxRate).toBe(0.9);
    expect(resEur.netProfitUsdPerDay).toBeCloseTo(25.38821369212389, 8);
    expect(resEur.netProfitPerDay).toBeCloseTo(22.849392322911502, 8);
  });

  it('5. Returns status="unsupported" for zkSNARK/ALEO (Equihash/ZEC unlocked in Phase 6) and "unavailable" when snapshot is missing or >6h old', () => {
    const equihashBase = toBaseHashrate(420, 'kSol/s')!;
    expect(equihashBase).toBe(420_000);

    const unsupported = calculateProfitability({
      algorithm: 'zkSNARK',
      hashrateBase: 36e6,
      powerWatts: 360,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      snapshot: TEST_SNAPSHOT,
      nowMs: NOW_MS,
    });
    expect(unsupported.status).toBe('unsupported');
    expect(unsupported.netProfitUsdPerDay).toBeNull();

    // >30 min -> stale (still calculable with stale badge)
    const staleAtMs = Date.parse(TEST_SNAPSHOT.fetchedAtIso) + ORACLE_STALE_AFTER_MS + 1000;
    expect(evaluateSnapshotFreshness(TEST_SNAPSHOT.fetchedAtIso, staleAtMs).status).toBe('stale');
    const staleRes = calculateProfitability({
      algorithm: 'SHA-256',
      hashrateBase: 234e12,
      powerWatts: 3510,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      snapshot: TEST_SNAPSHOT,
      nowMs: staleAtMs,
    });
    expect(staleRes.status).toBe('ok');
    expect(staleRes.freshness).toBe('stale');

    // >6h -> expired (calculator disabled -> unavailable)
    const expiredAtMs = Date.parse(TEST_SNAPSHOT.fetchedAtIso) + ORACLE_EXPIRED_AFTER_MS + 1000;
    expect(evaluateSnapshotFreshness(TEST_SNAPSHOT.fetchedAtIso, expiredAtMs).status).toBe('expired');
    const expiredRes = calculateProfitability({
      algorithm: 'SHA-256',
      hashrateBase: 234e12,
      powerWatts: 3510,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      snapshot: TEST_SNAPSHOT,
      nowMs: expiredAtMs,
    });
    expect(expiredRes.status).toBe('unavailable');
    expect(expiredRes.netProfitUsdPerDay).toBeNull();

    // Missing snapshot -> unavailable
    const noSnap = calculateProfitability({
      algorithm: 'SHA-256',
      hashrateBase: 234e12,
      powerWatts: 3510,
      electricityPrice: { value: 0.08, currency: 'USD' },
      poolFeePct: 1.5,
      pueOverheadFactor: 0,
      snapshot: null,
      nowMs: NOW_MS,
    });
    expect(noSnap.status).toBe('unavailable');
  });
});
