import { describe, it, expect, beforeEach } from 'vitest';
import {
  PRODUCTION_RELEASE,
  PUBLIC_LIVE_PUBLISH,
  PUBLIC_RENDER_VENDOR_LABELS,
  LICENSE_GATE,
  WIDE_SEMANTICS_GATE,
  POLLING_CONTRACTS,
  isProfitLaneEnabled,
  isAlgorithmProfitLaneEnabled,
  assertPollingModeCompliance,
  ALTCOIN_PROFIT_DISABLED_NOTICE,
} from '../src/config/gates';
import {
  validateHydroContract,
  getQuarantineLog,
  clearQuarantineLog,
} from '../src/lib/validators/hydroContract';
import {
  evaluatePriceOraclePair,
  evaluateBtcNetworkStats,
  evaluateLtcNetworkStats,
  evaluateDogeNetworkStats,
  calculateDifficultyFromBits,
  BtcLtcStateTransitionGuard,
} from '../src/services/oracles';
import {
  calculateBtcSoloOdds,
  BTC_SOLO_REFERENCE_DEVICES,
} from '../src/utils/calculations';
import {
  calculateProfitability,
  type LiveOracleSnapshot,
} from '../src/core/profitability';
import {
  UI_TRUST_BADGES,
  ALLOWED_BADGE_KEYS,
  isBadgePrefixConsistent,
  resolveVendorTrustBadge,
  resolveOfferPresentation,
  sortOrganicOffersM2,
} from '../src/data/uiTrustBadges';
import {
  assertBtMinersUrlRobotsCompliant,
  sanitizeScrapedPrice,
  classifyHttpFeedStatus,
} from '../src/services/scrapers';
import { buildConditionalProductJsonLd } from '../src/utils/schemaOrg';
import vendorSeed from '../src/data/vendors-v2-seed.json';

describe('Phase 1.5 Compliance Suite — Gates, F04, F03, Solo-Poisson, Altcoin Blocks & M1-M4', () => {
  describe('1. Global Feature, License & Publish Gates (Fail-Closed Defaults)', () => {
    it('starts strictly fail-closed on production_release, public_live_publish, and vendor labels', () => {
      expect(PRODUCTION_RELEASE).toBe(false);
      expect(PUBLIC_LIVE_PUBLISH).toBe(false);
      expect(PUBLIC_RENDER_VENDOR_LABELS).toBe(false);
      expect(LICENSE_GATE).toBe('FAIL_BLOCKED');
      expect(WIDE_SEMANTICS_GATE).toBe('FAIL_BLOCKED');
    });

    it('prevents mixing F03_STANDARD and BUDGET_300S polling modes simultaneously', () => {
      const mixed = assertPollingModeCompliance(['F03_STANDARD', 'BUDGET_300S'], 'PASS_APPROVED');
      expect(mixed.allowed).toBe(false);
      expect(mixed.reason).toMatch(/F03_STANDARD and BUDGET_300S polling modes must never be mixed/);

      const offline = assertPollingModeCompliance(['OFFLINE_FIXTURE']);
      expect(offline.allowed).toBe(true);
      expect(POLLING_CONTRACTS.BUDGET_300S.dailyBudgetCallsMax).toBe(1000);
      expect(POLLING_CONTRACTS.BUDGET_300S.dogeFreshTtlSec).toBe(360);
    });
  });

  describe('2. F04 Field-Wise Hydro Contract Validator (Mode R, Mode O, Mode N)', () => {
    beforeEach(() => {
      clearQuarantineLog();
    });

    it('rejects missing Mode R fields (cooling_type, hashrate_nominal, power_w, efficiency_j_per_th) and logs to quarantine', () => {
      const res = validateHydroContract({
        cooling_type: 'hydro',
        hashrate_nominal: 860,
        // power_w missing
        efficiency_j_per_th: 13,
      });
      expect(res.valid).toBe(false);
      expect(res.status).toBe('rejected_quarantined');
      expect(res.rejectionReasons.some((r) => r.includes('power_w') && r.includes('Mode R'))).toBe(
        true
      );
      expect(getQuarantineLog().length).toBe(1);
    });

    it('rejects silent type coercion (string numbers or booleans on numeric fields)', () => {
      const resString = validateHydroContract({
        cooling_type: 'hydro',
        hashrate_nominal: '860',
        power_w: 11180,
        efficiency_j_per_th: 13,
      });
      expect(resString.valid).toBe(false);

      const resBool = validateHydroContract({
        cooling_type: 'hydro',
        hashrate_nominal: 860,
        power_w: true,
        efficiency_j_per_th: 13,
      });
      expect(resBool.valid).toBe(false);
    });

    it('omits unknown Mode O fields (undefined) and rejects explicit null on Mode O fields', () => {
      const validWithOmitted = validateHydroContract({
        cooling_type: 'hydro',
        hashrate_nominal: 860,
        power_w: 11180,
        efficiency_j_per_th: 13,
        algorithm: 'SHA-256',
        hashrate_unit: 'TH/s',
        efficiency_unit: 'J/TH',
        source_urls: ['https://shop.bitmain.com'],
        verified_at: '2026-11-05T19:15:30Z',
        pue_overhead_factor: 0.05,
      });
      expect(validWithOmitted.valid).toBe(true);
      expect('dry_cooler_or_cdu_required' in (validWithOmitted.sanitizedSpec ?? {})).toBe(false);
      expect(validWithOmitted.calculabilityStatus).toBe('calculable');
      expect(validWithOmitted.canCalculateNetWithCooling).toBe(true);

      const invalidNullOnModeO = validateHydroContract({
        cooling_type: 'hydro',
        hashrate_nominal: 860,
        power_w: 11180,
        efficiency_j_per_th: 13,
        dry_cooler_or_cdu_required: null,
      });
      expect(invalidNullOnModeO.valid).toBe(false);
      expect(
        invalidNullOnModeO.rejectionReasons.some(
          (r) => r.includes('dry_cooler_or_cdu_required') && r.includes('Mode O')
        )
      ).toBe(true);
    });

    it('marks miner as not_calculable when algorithm or source_urls is missing, and blocks net-with-cooling when pue_overhead_factor is omitted on hydro', () => {
      const res = validateHydroContract({
        cooling_type: 'hydro',
        hashrate_nominal: 860,
        power_w: 11180,
        efficiency_j_per_th: 13,
        // algorithm, source_urls, and pue_overhead_factor omitted
      });
      expect(res.valid).toBe(true);
      expect(res.calculabilityStatus).toBe('not_calculable');
      expect(res.canCalculateNetWithCooling).toBe(false);
    });
  });

  describe('3. F03 Oracle & Fail-Closed Engine Tests', () => {
    const nowMs = Date.parse('2026-11-05T19:16:00Z');
    const fetchedAtMs = Date.parse('2026-11-05T19:15:30Z');

    it('triggers status="conflict" and priceUsd=null when CoinGecko vs Kraken USD drifts > 5%', () => {
      const priceEval = evaluatePriceOraclePair({
        coin: 'BTC',
        primaryCg: {
          provider: 'coingecko',
          coin: 'BTC',
          quoteCurrency: 'USD',
          priceUsd: 70000,
          fetchedAtMs,
          sourceUpdatedAtMs: fetchedAtMs,
          responseSha256: 'cg-sha',
        },
        secondaryKraken: {
          provider: 'kraken',
          coin: 'BTC',
          quoteCurrency: 'USD',
          priceUsd: 75000, // ~7.14% drift (> 5%)
          fetchedAtMs,
          sourceUpdatedAtMs: fetchedAtMs,
          responseSha256: 'kr-sha',
        },
        nowMs,
        mode: 'F03_STANDARD',
      });
      expect(priceEval.status).toBe('conflict');
      expect(priceEval.priceUsd).toBeNull();

      // Verify downstream profitability returns unavailable when price oracle is in conflict (null price)
      const conflictSnapshot: LiveOracleSnapshot = {
        snapshotId: 'conflict-test',
        mode: 'F03_STANDARD',
        fetchedAtIso: new Date(nowMs).toISOString(),
        sourceUpdatedAtIso: new Date(fetchedAtMs).toISOString(),
        freshnessStatus: 'conflict',
        responseSha256: 'conflict-sha',
        btc: {
          priceUsd: priceEval.priceUsd,
          difficulty: 148364561003867.4,
          blockReward: 3.125,
          blockHeight: 922371,
          source: 'mempool.space',
        },
        ltc: { priceUsd: null, difficulty: null, blockReward: null, blockHeight: null, source: '' },
        doge: { priceUsd: null, difficulty: null, blockReward: null, blockHeight: null, source: '' },
        fxRates: { USD: 1 },
        fxSource: 'USD',
        fxUpdatedAtIso: null,
      };

      const prof = calculateProfitability({
        algorithm: 'SHA-256',
        hashrateBase: 200e12,
        powerWatts: 3500,
        electricityPrice: { value: 0.08, currency: 'USD' },
        poolFeePct: 1.5,
        pueOverheadFactor: 0,
        hardwarePriceUsd: 3500,
        snapshot: conflictSnapshot,
        nowMs,
      });
      expect(prof.status).toBe('unavailable');
      expect(prof.netProfitUsdPerDay).toBeNull();
      expect(prof.roiDays).toBeNull();
    });

    it('triggers status="conflict" when BTC or LTC difficulty drifts > 0.001% between primary and WhatToMine', () => {
      const btcGuard = new BtcLtcStateTransitionGuard('F03_STANDARD');
      const btcConflict = evaluateBtcNetworkStats({
        observation: {
          mempool: {
            currentDifficulty: 148364561003867.4,
            fetchedAtMs,
            responseSha256: 'mp-sha',
          },
          whatToMine: {
            difficulty: 148370000000000.0, // > 0.001% drift
            blockReward: 3.125,
            lastBlock: 922371,
            timestampMs: fetchedAtMs,
            fetchedAtMs,
            responseSha256: 'wtm-sha',
          },
        },
        nowMs,
        mode: 'F03_STANDARD',
        transitionGuard: btcGuard,
      });
      expect(btcConflict.status).toBe('conflict');
      expect(btcConflict.difficulty).toBeNull();
    });

    it('triggers status="unconfirmed" when LTC BlockCypher height delta is outside [0, 2]', () => {
      const ltcGuard = new BtcLtcStateTransitionGuard('F03_STANDARD');
      const ltcUnconfirmed = evaluateLtcNetworkStats({
        observation: {
          litecoinspace: {
            currentDifficulty: 45000000,
            fetchedAtMs,
            responseSha256: 'ltc-sha',
          },
          whatToMine: {
            difficulty: 45000000,
            blockReward: 6.25,
            lastBlock: 2800000,
            timestampMs: fetchedAtMs,
            fetchedAtMs,
            responseSha256: 'wtm-ltc-sha',
          },
          blockCypher: {
            height: 2799995, // heightDelta = -5 (outside [0, 2])
            fetchedAtMs,
            responseSha256: 'bcy-ltc-sha',
          },
        },
        nowMs,
        mode: 'F03_STANDARD',
        transitionGuard: ltcGuard,
      });
      expect(ltcUnconfirmed.status).toBe('unconfirmed');
      expect(ltcUnconfirmed.difficulty).toBeNull();
    });

    it('enforces the 2-round state transition lock on cold start and after a Difficulty/Reward change', () => {
      const guard = new BtcLtcStateTransitionGuard('F03_STANDARD');
      const baseObs = {
        mempool: {
          currentDifficulty: 148364561003867.4,
          fetchedAtMs,
          responseSha256: 'mp-1',
        },
        whatToMine: {
          difficulty: 148364561003867.4,
          blockReward: 3.125,
          lastBlock: 922371,
          timestampMs: fetchedAtMs,
          fetchedAtMs,
          responseSha256: 'wtm-1',
        },
      };

      // Round 1 (cold start): unconfirmed
      const round1 = evaluateBtcNetworkStats({
        observation: baseObs,
        nowMs,
        mode: 'F03_STANDARD',
        transitionGuard: guard,
      });
      expect(round1.status).toBe('unconfirmed');

      // Round 2 (+180s regular cycle): confirmed fresh
      const round2Ms = nowMs + 180 * 1000;
      const round2FetchedMs = round2Ms - 10 * 1000;
      const round2 = evaluateBtcNetworkStats({
        observation: {
          mempool: { ...baseObs.mempool, fetchedAtMs: round2FetchedMs },
          whatToMine: {
            ...baseObs.whatToMine,
            fetchedAtMs: round2FetchedMs,
            timestampMs: round2FetchedMs,
          },
        },
        nowMs: round2Ms,
        mode: 'F03_STANDARD',
        transitionGuard: guard,
      });
      expect(round2.status).toBe('fresh');
      expect(round2.difficulty).toBeCloseTo(148364561003867.4, 2);

      // Difficulty epoch jump -> Round 1 of new state is locked as unconfirmed
      const jump1Ms = round2Ms + 180 * 1000;
      const jump1FetchedMs = jump1Ms - 10 * 1000;
      const jumpRound1 = evaluateBtcNetworkStats({
        observation: {
          mempool: {
            currentDifficulty: 150000000000000.0,
            fetchedAtMs: jump1FetchedMs,
            responseSha256: 'mp-jump1',
          },
          whatToMine: {
            difficulty: 150000000000000.0,
            blockReward: 3.125,
            lastBlock: 922372,
            timestampMs: jump1FetchedMs,
            fetchedAtMs: jump1FetchedMs,
            responseSha256: 'wtm-jump1',
          },
        },
        nowMs: jump1Ms,
        mode: 'F03_STANDARD',
        transitionGuard: guard,
      });
      expect(jumpRound1.status).toBe('unconfirmed');

      // Round 2 (+180s regular cycle) of new state -> confirmed fresh
      const jump2Ms = jump1Ms + 180 * 1000;
      const jump2FetchedMs = jump2Ms - 10 * 1000;
      const jumpRound2 = evaluateBtcNetworkStats({
        observation: {
          mempool: {
            currentDifficulty: 150000000000000.0,
            fetchedAtMs: jump2FetchedMs,
            responseSha256: 'mp-jump2',
          },
          whatToMine: {
            difficulty: 150000000000000.0,
            blockReward: 3.125,
            lastBlock: 922373,
            timestampMs: jump2FetchedMs,
            fetchedAtMs: jump2FetchedMs,
            responseSha256: 'wtm-jump2',
          },
        },
        nowMs: jump2Ms,
        mode: 'F03_STANDARD',
        transitionGuard: guard,
      });
      expect(jumpRound2.status).toBe('fresh');
      expect(jumpRound2.difficulty).toBe(150000000000000.0);
    });

    it('computes DOGE difficulty deterministically from BlockCypher compact nBits (436249160 and 427209881) and marks source="blockcypher_bits"', () => {
      const d1 = calculateDifficultyFromBits(436249160);
      const d2 = calculateDifficultyFromBits(427209881);
      expect(d1).toBeCloseTo(26465791.704217214, 6);
      expect(d2).toBeCloseTo(36181164.494567186, 6);

      const dogeFallback = evaluateDogeNetworkStats({
        observation: {
          // blockchair omitted -> triggers qualified fallback to BlockCypher header nBits
          blockCypherHeader: {
            height: 6445352,
            hash: '00000000000000123456',
            bits: 427209881,
            blockTimeMs: fetchedAtMs,
            fetchedAtMs,
            responseSha256: 'bcy-doge-sha',
          },
        },
        nowMs,
        mode: 'F03_STANDARD',
      });
      expect(dogeFallback.status).toBe('fresh');
      expect(dogeFallback.source).toBe('blockcypher_bits');
      expect(dogeFallback.difficulty).toBeCloseTo(36181164.494567186, 6);
    });
  });

  describe('4. Solo-Poisson-Tests (P1-MATH-02 with -Math.expm1)', () => {
    it('computes exact Poisson odds for Bitaxe Gamma 601 (1.2 TH/s = 1.2e12 H/s) against D = 148364561003867.4', () => {
      const refDiff = 148364561003867.4;
      const bitaxe = calculateBtcSoloOdds(
        BTC_SOLO_REFERENCE_DEVICES.BITAXE_GAMMA_601.hashrateHs,
        refDiff
      );
      expect(bitaxe).not.toBeNull();
      expect(bitaxe!.lambdaDay).toBeCloseTo(1.6270651812466152e-7, 18);
      expect(bitaxe!.dailyBlockProbability).toBeCloseTo(-Math.expm1(-bitaxe!.lambdaDay), 18);
      expect(bitaxe!.yearlyBlockProbability).toBeCloseTo(-Math.expm1(-365 * bitaxe!.lambdaDay), 15);
      expect(bitaxe!.dailyBlockOddsPct).toBeCloseTo(0.0000162706504886, 12);
      expect(bitaxe!.yearlyBlockOddsPct).toBeCloseTo(0.00593861170216, 8);
      expect(bitaxe!.expectedYearsToBlock).toBeCloseTo(16838.45281, 4);
    });

    it('computes exact Poisson odds for NerdQAxe++ BM1370 (4.8 TH/s = 4.8e12 H/s) against D = 148364561003867.4', () => {
      const refDiff = 148364561003867.4;
      const nerdqaxe = calculateBtcSoloOdds(
        BTC_SOLO_REFERENCE_DEVICES.NERDQAXE_PLUS_PLUS_BM1370.hashrateHs,
        refDiff
      );
      expect(nerdqaxe).not.toBeNull();
      expect(nerdqaxe!.lambdaDay).toBeCloseTo(6.508260724986461e-7, 18);
      expect(nerdqaxe!.dailyBlockProbability).toBeCloseTo(-Math.expm1(-nerdqaxe!.lambdaDay), 18);
      expect(nerdqaxe!.yearlyBlockProbability).toBeCloseTo(
        -Math.expm1(-365 * nerdqaxe!.lambdaDay),
        15
      );
      expect(nerdqaxe!.dailyBlockOddsPct).toBeCloseTo(0.0000650825860711, 12);
      expect(nerdqaxe!.yearlyBlockOddsPct).toBeCloseTo(0.02375233033346, 9);
      expect(nerdqaxe!.expectedYearsToBlock).toBeCloseTo(4209.6132, 4);
    });
  });

  describe('5. Altcoin Profit Lane Gate Tests (WIDE_SEMANTICS_GATE = FAIL_BLOCKED except Phase 6 Equihash/ZEC)', () => {
    it('blocks ALEO, XMR, and ALPH on isProfitLaneEnabled while enabling ZEC/Equihash cleanly', () => {
      expect(isProfitLaneEnabled('ZEC')).toBe(true);
      expect(isAlgorithmProfitLaneEnabled('Equihash')).toBe(true);

      for (const coin of ['ALEO', 'XMR', 'ALPH'] as const) {
        expect(isProfitLaneEnabled(coin)).toBe(false);
      }

      for (const algo of ['zkSNARK', 'RandomX', 'Blake3']) {
        expect(isAlgorithmProfitLaneEnabled(algo)).toBe(false);
        const prof = calculateProfitability({
          algorithm: algo,
          hashrateBase: 300e6,
          powerWatts: 500,
          electricityPrice: { value: 0.08, currency: 'USD' },
          poolFeePct: 1.5,
          pueOverheadFactor: 0,
          hardwarePriceUsd: 1500,
          snapshot: null,
        });
        expect(prof.status).toBe('unsupported');
        expect(prof.netProfitUsdPerDay).toBeNull();
        expect(prof.breakEvenElectricityUsdPerKwh).toBeNull();
        expect(prof.roiDays).toBeNull();
      }
      expect(ALTCOIN_PROFIT_DISABLED_NOTICE.de).toBe(
        'Rentabilitätsberechnung für diesen Algorithmus derzeit deaktiviert (Einheiten- und Orakel-Verifikation ausstehend)'
      );
    });
  });

  describe('6. M1–M4 Monetization Isolation, Canonical UI Trust Badges & 32-Vendor Seed Matrix', () => {
    it('validates all 32 vendor records in vendors-v2-seed.json (16 legit, 15 suspect, 1 scam)', () => {
      const vendors = vendorSeed.vendors;
      expect(vendors.length).toBe(32);

      const legitCount = vendors.filter((v) => v.status === 'legit').length;
      const suspectCount = vendors.filter((v) => v.status === 'suspect').length;
      const scamCount = vendors.filter((v) => v.status === 'scam').length;
      expect(legitCount).toBe(16);
      expect(suspectCount).toBe(15);
      expect(scamCount).toBe(1);

      for (const v of vendors) {
        expect(isBadgePrefixConsistent(v.status, v.badge_key)).toBe(true);
        expect(v.evidence_urls.length).toBeGreaterThan(0);
      }
    });

    it('(a) M2: Sponsorship flag (is_sponsored) never alters organic sort order', () => {
      const offers = [
        {
          id: 'offer-expensive-sponsored',
          price: 4200,
          delivery_days: 7,
          is_sponsored: true,
        },
        {
          id: 'offer-cheaper-unsponsored',
          price: 3800,
          delivery_days: 7,
          is_sponsored: false,
        },
      ];

      const sorted = sortOrganicOffersM2(offers);
      expect(sorted[0].id).toBe('offer-cheaper-unsponsored');
      expect(sorted[1].id).toBe('offer-expensive-sponsored');
    });

    it('(b) M3: Sponsorship and affiliate flags never alter status or badge_key', () => {
      const baseVendor = {
        name: 'BT-Miners',
        url: 'https://bt-miners.com',
        status: 'suspect' as const,
        badge_key: 'suspect:brand_auth_dispute' as const,
        evidence_urls: ['https://www.bitdeer.com/official-announcement'],
      };

      const withoutMonetization = resolveVendorTrustBadge(
        {
          ...baseVendor,
          is_sponsored: false,
          is_affiliate: false,
        },
        'de'
      );
      const withMonetization = resolveVendorTrustBadge(
        {
          ...baseVendor,
          is_sponsored: true,
          is_affiliate: true,
        },
        'de'
      );

      expect(withMonetization.effectiveStatus).toBe(withoutMonetization.effectiveStatus);
      expect(withMonetization.badgeLabel).toBe(withoutMonetization.badgeLabel);
      expect(withMonetization.shortText).toBe(withoutMonetization.shortText);
    });

    it('(c) M4: scam (bitmain.us.com) gets no outbound/affiliate link; suspect (BT-Miners, OneMiners, Antminer Distribution, MillionMiner) gets affiliate params stripped', () => {
      const scamPresentation = resolveOfferPresentation(
        {
          id: 'scam-offer-1',
          vendorName: 'bitmain.us.com',
          url: 'https://bitmain.us.com/product/s21?ref=cmd&utm_source=aff',
          price: 1999,
          currency: 'USD',
          is_sponsored: true,
          is_affiliate: true,
          vendorTrust: {
            name: 'bitmain.us.com',
            url: 'https://bitmain.us.com',
            status: 'scam',
            badge_key: 'scam:manufacturer_impersonation_warning',
            evidence_urls: ['https://support.bitmain.com/hc/en-us/articles/4405875840153'],
          },
        },
        'de'
      );
      expect(scamPresentation.allowOutboundLink).toBe(false);
      expect(scamPresentation.outboundHref).toBeNull();
      expect(scamPresentation.isAffiliateActive).toBe(false);
      expect(scamPresentation.monetizationDisabled).toBe(true);

      const suspectDomains = [
        {
          name: 'BT-Miners',
          badge_key: 'suspect:brand_auth_dispute' as const,
          url: 'https://bt-miners.com/products/s21?ref=cmd&aff=123',
        },
        {
          name: 'OneMiners',
          badge_key: 'suspect:unverified_official_claim' as const,
          url: 'https://oneminers.com/products/s21?utm_source=partner&partner=7',
        },
        {
          name: 'Antminer Distribution',
          badge_key: 'suspect:unresolved_delivery_or_legal_claim' as const,
          url: 'https://www.antminerdistribution.com/antminer-s21/?ref=test&affiliate=1',
        },
        {
          name: 'MillionMiner',
          badge_key: 'suspect:unresolved_delivery_or_legal_claim' as const,
          url: 'https://www.millionminer.com/s21.html?ref=cmd&clickid=99',
        },
      ];

      for (const item of suspectDomains) {
        const pres = resolveOfferPresentation(
          {
            id: `suspect-${item.name}`,
            vendorName: item.name,
            url: item.url,
            price: 3500,
            currency: 'USD',
            is_sponsored: false,
            is_affiliate: true,
            vendorTrust: {
              name: item.name,
              url: item.url,
              status: 'suspect',
              badge_key: item.badge_key,
              evidence_urls: ['https://example.org/evidence'],
            },
          },
          'de'
        );
        expect(pres.isAffiliateActive).toBe(false);
        expect(pres.monetizationDisabled).toBe(true);
        expect(pres.outboundHref).not.toMatch(/ref=|aff=|affiliate=|utm_source=|partner=|clickid=/);
      }
    });

    it('(d) catches inconsistent status/badge_key combinations and missing evidence_urls, rendering as "unverifiziert"', () => {
      const mismatch = resolveVendorTrustBadge(
        {
          name: 'Inconsistent Vendor',
          url: 'https://example.com',
          status: 'legit',
          badge_key: 'suspect:brand_auth_dispute',
          evidence_urls: ['https://example.org/evidence'],
        },
        'de'
      );
      expect(mismatch.isValid).toBe(false);
      expect(mismatch.effectiveStatus).toBe('unverified');
      expect(mismatch.badgeLabel).toBe('unverifiziert');

      const missingEvidence = resolveVendorTrustBadge(
        {
          name: 'No Evidence Vendor',
          url: 'https://example.com',
          status: 'suspect',
          badge_key: 'suspect:unverified_official_claim',
          evidence_urls: [],
        },
        'de'
      );
      expect(missingEvidence.isValid).toBe(false);
      expect(missingEvidence.effectiveStatus).toBe('unverified');
      expect(missingEvidence.badgeLabel).toBe('unverifiziert');
    });

    it('(e) ensures raw internal badge keys never appear in rendered UI badge strings', () => {
      for (const rawKey of ALLOWED_BADGE_KEYS) {
        const copy = UI_TRUST_BADGES[rawKey];
        expect(copy.badgeDe).not.toContain('suspect:');
        expect(copy.badgeDe).not.toContain('scam:');
        expect(copy.badgeEn).not.toContain('suspect:');
        expect(copy.badgeEn).not.toContain('scam:');
      }
    });

    it('enforces P1-VEND-03 scraper rules and conditional Schema.org JSON-LD rules', () => {
      const badBtMiners = assertBtMinersUrlRobotsCompliant(
        'https://bt-miners.com/wp-json/wc/store/v1/products?page=2'
      );
      expect(badBtMiners.compliant).toBe(false);
      expect(badBtMiners.reason).toMatch(/Disallow: \/\*\?\*/);

      const goodBtMiners = assertBtMinersUrlRobotsCompliant(
        'https://bt-miners.com/wp-json/wc/store/products'
      );
      expect(goodBtMiners.compliant).toBe(true);

      expect(sanitizeScrapedPrice('Price on request')).toBeNull();
      expect(sanitizeScrapedPrice('$0.00')).toBeNull();
      expect(sanitizeScrapedPrice('$3,499.00')).toBe(3499);
      expect(classifyHttpFeedStatus(401, '')).toBe('locked');
      expect(classifyHttpFeedStatus(403, '')).toBe('blocked');

      // Conditional JSON-LD: no valid prices -> null
      const nullJsonLd = buildConditionalProductJsonLd({
        name: 'Antminer S21',
        brand: 'Bitmain',
        url: 'https://cryptominingdeals.com/miners/bitmain/antminer-s21',
        offers: [
          {
            id: 'poa-offer',
            vendorName: 'Bitmain',
            url: 'https://shop.bitmain.com',
            price: null, // "Price on request" -> null
            currency: 'USD',
          },
        ],
      });
      expect(nullJsonLd).toBeNull();
    });
  });
});
