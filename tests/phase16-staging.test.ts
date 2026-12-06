import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
  PRODUCTION_RELEASE,
  PUBLIC_LIVE_PUBLISH,
  PUBLIC_RENDER_VENDOR_LABELS,
  ORACLE_POLLING_MODE,
  ALTCOIN_PROFIT_DISABLED_NOTICE,
  evaluateAdminPreviewRequest,
} from '../src/config/gates';
import { runSeedValidationBatch } from '../scripts/seed-supabase-v2';
import { buildOfflineFixtureOracleSnapshot } from '../scripts/run-oracle-snapshot';
import {
  getAllCatalogMiners,
  getMinerByBrandAndSlug,
  getLatestOracleSnapshot,
  evaluateMinerSnapshotProfitability,
} from '../src/lib/catalog';
import {
  validateHydroContract,
  clearQuarantineLog,
  getQuarantineLog,
} from '../src/lib/validators/hydroContract';
import {
  generateRobotsTxt,
  generateSitemapIndexXml,
  generateSitemapHubsXml,
  generateSitemapModelsXml,
  generateSitemapSoloXml,
} from '../src/utils/sitemaps';

describe('Phase 1.6 & 1.7 Data Wiring, F04 457/457 Validation, Sitemaps & Staging Guard', () => {
  describe('1. F04 Batch Dry-Run over 457 Miners & 32 Vendors (seed-supabase-v2.ts)', () => {
    it('validates all 457 / 457 catalog miners (including ipollo-g1-mini with normalized null weight) through validateHydroContract()', () => {
      const { validMiners, quarantinedMiners, validVendors, report } = runSeedValidationBatch();

      expect(report.miners.totalInNormalizedData).toBe(457);
      expect(validMiners.length).toBe(457);
      expect(quarantinedMiners.length).toBe(0);

      // Verify ipollo-g1-mini is now valid in the batch
      const ipollo = validMiners.find((m) => m.id === 'ipollo-g1-mini');
      expect(ipollo).toBeDefined();
      expect(ipollo!.calculability_status).toBe('not_calculable');

      // Calculability breakdown: 234 calculable (188 SHA-256 + 46 Scrypt) and 223 spec-only (not_calculable)
      expect(report.miners.calculableCount).toBe(234);
      expect(report.miners.breakdownByAlgorithm.sha256Calculable).toBe(188);
      expect(report.miners.breakdownByAlgorithm.scryptCalculable).toBe(46);
      expect(report.miners.notCalculableCount).toBe(223);
      expect(report.miners.hydroCanCalculateNetWithCoolingCount).toBe(33);

      // All 32 vendors (16 legit, 15 suspect, 1 scam) pass prefix and evidence checks
      expect(validVendors.length).toBe(32);
      expect(report.vendors.countsByStatus).toEqual({
        legit: 16,
        suspect: 15,
        scam: 1,
      });

      // Verify dry-run report file exists on disk
      const reportPath = path.resolve(process.cwd(), 'docs/_scratch/seed-dry-run-report.json');
      expect(fs.existsSync(reportPath)).toBe(true);
    });

    it('routes synthetic negative Mode-R/O/N violations to hydro_spec_quarantine_log', () => {
      clearQuarantineLog();
      const syntheticInvalid = validateHydroContract({
        cooling_type: 'air',
        hashrate_nominal: 1.2,
        power_w: 100,
        efficiency_j_per_th: 83.333333,
        net_weight_kg: 0, // Mode-N violation: 0 instead of > 0 or null
      });
      expect(syntheticInvalid.valid).toBe(false);
      expect(
        syntheticInvalid.rejectionReasons.some((r) => r.includes("Mode N violation on 'net_weight_kg'"))
      ).toBe(true);
      expect(getQuarantineLog().length).toBe(1);
    });
  });

  describe('2. Protected Admin-Preview Guard (src/middleware.ts & src/config/gates.ts)', () => {
    it('keeps all protective default gates strictly fail-closed', () => {
      expect(PRODUCTION_RELEASE).toBe(false);
      expect(PUBLIC_LIVE_PUBLISH).toBe(false);
      expect(PUBLIC_RENDER_VENDOR_LABELS).toBe(false);
      expect(ORACLE_POLLING_MODE).toBe('OFFLINE_FIXTURE');
    });

    it('denies Admin-Preview when secret query parameter and cookie are missing or invalid', () => {
      const publicReq = evaluateAdminPreviewRequest({
        requestUrl: 'https://cryptominingdeals.com/miners/bitmain/antminer-s21e-xp-hyd-3u',
        cookieHeader: null,
        cookieValue: null,
        configuredSecret: 'test-admin-preview-secret',
      });
      expect(publicReq.isAdminPreview).toBe(false);
      expect(publicReq.shouldSetCookie).toBe(false);
      expect(publicReq.setCookieHeaderValue).toBeNull();
      expect(publicReq.robotsTagHeader).toBe('noindex, nofollow');

      const wrongSecretReq = evaluateAdminPreviewRequest({
        requestUrl:
          'https://cryptominingdeals.com/miners/bitmain/antminer-s21e-xp-hyd-3u?admin_preview=wrong-secret',
        cookieHeader: null,
        cookieValue: null,
        configuredSecret: 'test-admin-preview-secret',
      });
      expect(wrongSecretReq.isAdminPreview).toBe(false);
      expect(wrongSecretReq.shouldSetCookie).toBe(false);
    });

    it('activates Admin-Preview on valid ?admin_preview=<SECRET>, sets HttpOnly Secure SameSite=Strict Max-Age cookie, and keeps X-Robots-Tag: noindex, nofollow', () => {
      const validSecretReq = evaluateAdminPreviewRequest({
        requestUrl:
          'https://cryptominingdeals.com/miners/bitmain/antminer-s21e-xp-hyd-3u?admin_preview=test-admin-preview-secret',
        cookieHeader: null,
        cookieValue: null,
        configuredSecret: 'test-admin-preview-secret',
      });
      expect(validSecretReq.isAdminPreview).toBe(true);
      expect(validSecretReq.shouldSetCookie).toBe(true);
      expect(validSecretReq.setCookieHeaderValue).toBe(
        'cmd_admin_preview=1; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800'
      );
      expect(validSecretReq.robotsTagHeader).toBe('noindex, nofollow');

      // Subsequent request with cookie
      const cookieReq = evaluateAdminPreviewRequest({
        requestUrl: 'https://cryptominingdeals.com/de/miners/bitmain/antminer-s21e-xp-hyd-3u',
        cookieHeader: 'theme=dark; cmd_admin_preview=1',
        cookieValue: '1',
        configuredSecret: 'test-admin-preview-secret',
      });
      expect(cookieReq.isAdminPreview).toBe(true);
      expect(cookieReq.shouldSetCookie).toBe(false);
      expect(cookieReq.robotsTagHeader).toBe('noindex, nofollow');
    });
  });

  describe('3. Single-Shot Oracle Snapshot Ingest (run-oracle-snapshot.ts)', () => {
    it('generates a complete F03-verified snapshot with SHA-256 hashes, block heights, and freshness metadata', () => {
      const snapshot = buildOfflineFixtureOracleSnapshot();
      expect(snapshot.mode).toBe('OFFLINE_FIXTURE');
      expect(snapshot.response_sha256).toMatch(/^[a-f0-9]{64}$/);
      expect(snapshot.block_height).toBe(922371);
      expect(snapshot.freshness_status).toBe('fresh');

      expect(snapshot.prices.BTC.status).toBe('fresh');
      expect(snapshot.prices.BTC.priceUsd).toBe(69450);
      expect(snapshot.networks.BTC.difficulty).toBe(148364561003867.4);

      expect(snapshot.prices.LTC.status).toBe('fresh');
      expect(snapshot.networks.LTC.status).toBe('fresh');

      expect(snapshot.prices.DOGE.status).toBe('fresh');
      expect(snapshot.networks.DOGE.status).toBe('fresh');
      expect(snapshot.networks.DOGE.blockHeight).toBe(6445352);

      const loadedFromCatalog = getLatestOracleSnapshot();
      expect(loadedFromCatalog.snapshot_id).toBe(snapshot.snapshot_id);
      expect(loadedFromCatalog.response_sha256).toBe(snapshot.response_sha256);
    });
  });

  describe('4. Catalog Wiring & PDP Route Evaluation (457/457 Valid Miners)', () => {
    it('exposes all 457 F04-valid miners in getAllCatalogMiners() including ipollo-g1-mini', () => {
      const catalogMiners = getAllCatalogMiners();
      expect(catalogMiners.length).toBe(457);
      const ipollo = catalogMiners.find((m) => m.id === 'ipollo-g1-mini');
      expect(ipollo).toBeDefined();
      expect(ipollo!.f04Validation.valid).toBe(true);
    });

    it('evaluates SHA-256 Hydro Miner (Antminer S21e XP Hyd 3U) with F04 cooling specs and F03 snapshot yield', () => {
      const hydroMiner = getMinerByBrandAndSlug('bitmain', 'antminer-s21e-xp-hyd-3u');
      expect(hydroMiner).toBeDefined();
      expect(hydroMiner!.cooling).toBe('Hydro');
      expect(hydroMiner!.cooling_infra_spec?.cooling_type).toBe('hydro');
      expect(hydroMiner!.cooling_infra_spec?.pue_overhead_factor).toBe(0.05);
      expect(hydroMiner!.cooling_infra_spec?.dry_cooler_or_cdu_required).toBe(true);
      expect(hydroMiner!.cooling_infra_spec?.voltage).toBe('380-415V');
      expect(hydroMiner!.cooling_infra_spec?.inlet_temp_range_c).toEqual([20, 50]);
      expect(hydroMiner!.cooling_infra_spec?.flow_rate_l_min).toEqual([8, 12]);

      const evalRes = evaluateMinerSnapshotProfitability(hydroMiner!, 0.08, 0.015);
      expect(evalRes.profitability.calculable).toBe(true);
      expect(evalRes.profitability.calculationMode).toBe('btc_sha256');
      expect(evalRes.profitability.coinsPerDay.BTC).toBeGreaterThan(0);
      expect(evalRes.profitability.currentNetProfit).not.toBeNull();
      expect(evalRes.provenance.blockHeight).toBe(922371);
    });

    it('evaluates Scrypt Miner (Antminer L9 17Gh) with merged LTC + DOGE snapshot yield', () => {
      const scryptMiner = getMinerByBrandAndSlug('bitmain', 'antminer-l9-17gh');
      expect(scryptMiner).toBeDefined();
      const evalRes = evaluateMinerSnapshotProfitability(scryptMiner!, 0.08, 0.015);
      expect(evalRes.profitability.calculable).toBe(true);
      expect(evalRes.profitability.calculationMode).toBe('scrypt_merged_ltc_doge');
      expect(evalRes.profitability.coinsPerDay.LTC).toBeGreaterThan(0);
      expect(evalRes.profitability.coinsPerDay.DOGE).toBeGreaterThan(0);
      expect(evalRes.profitability.currentNetProfit).not.toBeNull();
      expect(evalRes.provenance.blockHeight).toBe(6445352);
    });

    it('strictly disables profitability and returns ALTCOIN_PROFIT_DISABLED_NOTICE for Goldshell AE-BOX II (zkSNARK) and Antminer Z15 (Equihash)', () => {
      const aleoMiner = getMinerByBrandAndSlug('goldshell', 'ae-box-ii');
      expect(aleoMiner).toBeDefined();
      expect(aleoMiner!.algorithm).toBe('zkSNARK');
      const aleoEval = evaluateMinerSnapshotProfitability(aleoMiner!, 0.08, 0.015);
      expect(aleoEval.profitability.calculable).toBe(false);
      expect(aleoEval.profitability.currentNetProfit).toBeNull();
      expect(aleoEval.profitability.breakEvenElectricity).toBeNull();
      expect(aleoEval.profitability.roiDays).toBeNull();
      expect(aleoEval.profitability.disabledNoticeDe).toBe(ALTCOIN_PROFIT_DISABLED_NOTICE.de);

      const zecMiner = getMinerByBrandAndSlug('bitmain', 'antminer-z15');
      expect(zecMiner).toBeDefined();
      expect(zecMiner!.algorithm).toBe('Equihash');
      const zecEval = evaluateMinerSnapshotProfitability(zecMiner!, 0.08, 0.015);
      expect(zecEval.profitability.calculable).toBe(false);
      expect(zecEval.profitability.currentNetProfit).toBeNull();
      expect(zecEval.profitability.breakEvenElectricity).toBeNull();
      expect(zecEval.profitability.roiDays).toBeNull();
      expect(zecEval.profitability.disabledNoticeDe).toBe(ALTCOIN_PROFIT_DISABLED_NOTICE.de);
    });
  });

  describe('5. Gate-Aware robots.txt & Split XML Sitemaps (Phase 1.7)', () => {
    it('outputs strict Disallow: / in robots.txt while PUBLIC_LIVE_PUBLISH === false, and Allow: / with Sitemap when true', () => {
      const stagingRobots = generateRobotsTxt(false, 'https://cryptominingdeals.com');
      expect(stagingRobots).toBe('User-agent: *\nDisallow: /\n');
      expect(stagingRobots).not.toContain('Allow: /');

      const liveRobots = generateRobotsTxt(true, 'https://cryptominingdeals.com');
      expect(liveRobots).toContain('User-agent: *');
      expect(liveRobots).toContain('Allow: /');
      expect(liveRobots).toContain('Disallow: /*?sort=');
      expect(liveRobots).toContain('Disallow: /*?admin_preview=');
      expect(liveRobots).toContain('Sitemap: https://cryptominingdeals.com/sitemap-index.xml');
    });

    it('generates valid XML sitemaps (index, hubs, 457 models, solo devices) with bidirectional xhtml:link hreflang="en|de|x-default"', () => {
      const indexXml = generateSitemapIndexXml('https://cryptominingdeals.com');
      expect(indexXml).toContain('<sitemapindex');
      expect(indexXml).toContain('https://cryptominingdeals.com/sitemap-hubs.xml');
      expect(indexXml).toContain('https://cryptominingdeals.com/sitemap-models.xml');
      expect(indexXml).toContain('https://cryptominingdeals.com/sitemap-solo.xml');

      const hubsXml = generateSitemapHubsXml('https://cryptominingdeals.com');
      expect(hubsXml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"');
      expect(hubsXml).toContain('https://cryptominingdeals.com/miners/bitmain');
      expect(hubsXml).toContain('https://cryptominingdeals.com/de/miners/bitmain');
      expect(hubsXml).toContain('hreflang="en"');
      expect(hubsXml).toContain('hreflang="de"');
      expect(hubsXml).toContain('hreflang="x-default"');

      const modelsXml = generateSitemapModelsXml('https://cryptominingdeals.com');
      // 457 models * 2 locales (EN + DE) = 914 <url> entries
      const urlMatches = modelsXml.match(/<url>/g) ?? [];
      expect(urlMatches.length).toBe(914);
      expect(modelsXml).toContain(
        'https://cryptominingdeals.com/miners/bitmain/antminer-s21e-xp-hyd-3u'
      );
      expect(modelsXml).toContain(
        'https://cryptominingdeals.com/de/miners/bitmain/antminer-s21e-xp-hyd-3u'
      );
      expect(modelsXml).toContain('https://cryptominingdeals.com/miners/ipollo/g1-mini');

      const soloXml = generateSitemapSoloXml('https://cryptominingdeals.com');
      expect(soloXml).toContain('https://cryptominingdeals.com/solo-mining/bitaxe-gamma-601');
      expect(soloXml).toContain('https://cryptominingdeals.com/de/solo-mining/bitaxe-gamma-601');
      expect(soloXml).toContain(
        'https://cryptominingdeals.com/solo-mining/nerdqaxe-plus-plus-bm1370'
      );
    });
  });
});
