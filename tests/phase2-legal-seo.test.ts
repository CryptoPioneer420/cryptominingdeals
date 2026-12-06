import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config as loadDotenv } from 'dotenv';
import { describe, it, expect } from 'vitest';
import {
  assertNoLegalPlaceholdersInProduction,
  scanForLegalPlaceholders,
} from '../scripts/check-legal-placeholders';
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  buildBreadcrumbListJsonLd,
} from '../src/utils/schemaOrg';
import { generateSitemapHubsXml } from '../src/utils/sitemaps';

loadDotenv({ path: path.resolve(process.cwd(), '.env.local') });
const hasSupabaseEnv = Boolean(
  (process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL) &&
    (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.PUBLIC_SUPABASE_ANON_KEY)
);

describe('Phase 2 Legal & SEO Compliance', () => {
  describe('1. {{TODO_LEGAL}} Production Build Gate', () => {
    it('allows staging builds while blocking PRODUCTION_RELEASE=true or PUBLIC_LIVE_PUBLISH=true when {{TODO_LEGAL}} exists', () => {
      const srcDir = path.resolve(process.cwd(), 'src');
      const matches = scanForLegalPlaceholders(srcDir);
      expect(matches.length).toBeGreaterThanOrEqual(10);

      // Staging must succeed
      expect(() =>
        assertNoLegalPlaceholdersInProduction({ PRODUCTION_RELEASE: 'false' }, srcDir)
      ).not.toThrow();

      // Production flags must throw
      expect(() =>
        assertNoLegalPlaceholdersInProduction({ PRODUCTION_RELEASE: 'true' }, srcDir)
      ).toThrow(/PRODUCTION BUILD BLOCKED/);
      expect(() =>
        assertNoLegalPlaceholdersInProduction({ PUBLIC_LIVE_PUBLISH: 'true' }, srcDir)
      ).toThrow(/PRODUCTION BUILD BLOCKED/);
    });

    it('allows PRODUCTION_RELEASE=true once zero {{TODO_LEGAL}} placeholders remain', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cmd-legal-clean-'));
      try {
        fs.writeFileSync(path.join(tmpDir, 'clean.astro'), '<p>Clean legal page</p>');
        const res = assertNoLegalPlaceholdersInProduction(
          { PRODUCTION_RELEASE: 'true' },
          tmpDir
        );
        expect(res.blocked).toBe(false);
        expect(res.matches).toEqual([]);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe('2. Schema.org Rich-Results Structural Validation', () => {
    it('builds valid Organization, WebSite, and BreadcrumbList JSON-LD', () => {
      const org = buildOrganizationJsonLd('https://cryptominingdeals.com') as Record<
        string,
        unknown
      >;
      expect(org['@context']).toBe('https://schema.org');
      expect(org['@type']).toBe('Organization');
      expect(org.name).toBe('CryptoMiningDeals');
      expect(org.url).toBe('https://cryptominingdeals.com');
      expect(org.logo).toBe('https://cryptominingdeals.com/og-default.png');

      const site = buildWebSiteJsonLd('https://cryptominingdeals.com', 'de') as Record<
        string,
        unknown
      >;
      expect(site['@context']).toBe('https://schema.org');
      expect(site['@type']).toBe('WebSite');
      expect(site.url).toBe('https://cryptominingdeals.com/de');
      expect(site.inLanguage).toBe('de');

      const crumbs = buildBreadcrumbListJsonLd(
        [
          { label: 'Catalog', href: '/' },
          { label: 'Bitmain', href: '/miners/bitmain' },
          { label: 'Bitmain Antminer S21 Pro' },
        ],
        'https://cryptominingdeals.com',
        'https://cryptominingdeals.com/miners/bitmain/antminer-s21-pro-234th'
      ) as {
        '@context': string;
        '@type': string;
        itemListElement: Array<{
          '@type': string;
          position: number;
          name: string;
          item: string;
        }>;
      };
      expect(crumbs['@context']).toBe('https://schema.org');
      expect(crumbs['@type']).toBe('BreadcrumbList');
      expect(crumbs.itemListElement).toHaveLength(3);
      expect(crumbs.itemListElement.map((i) => i.position)).toEqual([1, 2, 3]);
      expect(crumbs.itemListElement.every((i) => i['@type'] === 'ListItem')).toBe(true);
      expect(crumbs.itemListElement[0].item).toBe('https://cryptominingdeals.com/');
      expect(crumbs.itemListElement[1].item).toBe('https://cryptominingdeals.com/miners/bitmain');
      expect(crumbs.itemListElement[2].item).toBe(
        'https://cryptominingdeals.com/miners/bitmain/antminer-s21-pro-234th'
      );
    });
  });

  describe('3. Self-Hosted Fonts, Clean Title Hydration & Sitemap Hubs', () => {
    it('removes Google Fonts CDN links and usePageTitle() calls from core islands', () => {
      const root = process.cwd();
      const baseLayout = fs.readFileSync(
        path.join(root, 'src/layouts/BaseLayout.astro'),
        'utf8'
      );
      expect(baseLayout).not.toContain('fonts.googleapis.com');
      expect(baseLayout).not.toContain('fonts.gstatic.com');

      for (const relPath of [
        'src/components/islands/MinerList.tsx',
        'src/components/islands/Calculator.tsx',
        'src/components/islands/HostingDirectory.tsx',
      ]) {
        const source = fs.readFileSync(path.join(root, relPath), 'utf8');
        expect(source).not.toContain('usePageTitle');
      }
    });

    it.skipIf(!hasSupabaseEnv)(
      'includes investment-calculator + legal pages in sitemap-hubs.xml and excludes /scam-protection',
      async () => {
        const hubsXml = await generateSitemapHubsXml('https://cryptominingdeals.com');
        expect(hubsXml).toContain('https://cryptominingdeals.com/investment-calculator');
        expect(hubsXml).toContain('https://cryptominingdeals.com/de/investment-calculator');
        expect(hubsXml).toContain('https://cryptominingdeals.com/imprint');
        expect(hubsXml).toContain('https://cryptominingdeals.com/de/impressum');
        expect(hubsXml).toContain('https://cryptominingdeals.com/privacy');
        expect(hubsXml).toContain('https://cryptominingdeals.com/de/datenschutz');
        expect(hubsXml).toContain('https://cryptominingdeals.com/affiliate-disclosure');
        expect(hubsXml).toContain('https://cryptominingdeals.com/de/affiliate-offenlegung');
        expect(hubsXml).toContain('https://cryptominingdeals.com/methodology');
        expect(hubsXml).toContain('https://cryptominingdeals.com/de/methodik');
        expect(hubsXml).toContain('https://cryptominingdeals.com/bot');
        expect(hubsXml).toContain('https://cryptominingdeals.com/de/bot');
        expect(hubsXml).not.toContain('/scam-protection');
      }
    );
  });
});
