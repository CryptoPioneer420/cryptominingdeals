import { createClient } from '@supabase/supabase-js';
import {
  compliantGet,
  type CompliantFetchFn,
  BOT_USER_AGENT,
} from './http';
import {
  isPathAllowedByRobots,
  parseRobotsTxt,
  type ParsedRobots,
} from './robotsParser';
import {
  PHASE3_VENDOR_SEED_25,
  type SeedVendorSpec,
  type VendorPlatform,
  type VendorStatus,
} from './vendorSeed25';

export type TosScrapingClause = 'none' | 'prohibits' | 'unclear';

export interface VendorComplianceRecord {
  vendorId: string;
  name: string;
  domain: string | null;
  country: string;
  shipsTo: string[];
  platform: VendorPlatform;
  status: VendorStatus;
  robotsTxtRaw: string;
  robotsAllowsPaths: boolean;
  crawlDelay: number | null;
  tosUrl: string | null;
  tosScrapingClause: TosScrapingClause;
  checkedAtIso: string;
  checkedBy: string;
  notes: string;
}

const PROHIBITS_SCRAPING_PATTERNS: readonly RegExp[] = [
  /\b(prohibit(?:ed|s|ing)?|forbid(?:s|den)?|not\s+(?:use|access|employ|deploy)|shall\s+not|may\s+not|must\s+not|restrict(?:ed|s)?|untersagt|verboten|nicht\s+gestattet)\b[\s\S]{0,160}\b(scrap(?:e|ing)|spider(?:s)?|crawl(?:er|ing)?|robot(?:s)?|automated\s+(?:means|device|system|tool|access|software|script)|data\s+mining|harvest(?:ing)?|automatisiert(?:e|es|en)?)/i,
  /\b(scrap(?:e|ing)|spider(?:s)?|crawl(?:er|ing)?|robot(?:s)?|data\s+mining|automated\s+(?:means|device|system|tool|access|software|script)|automatisiert(?:e|es|en)?)\b[\s\S]{0,160}\b(prohibit(?:ed|s|ing)?|forbid(?:s|den)?|strictly\s+forbidden|not\s+permitted|without\s+(?:our\s+)?(?:express\s+)?prior\s+written\s+(?:consent|permission)|untersagt|verboten|nicht\s+gestattet)/i,
];

export function stripHtmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function classifyTosText(rawHtmlOrText: string): TosScrapingClause {
  const text = stripHtmlToText(rawHtmlOrText);
  if (text.length < 180) {
    return 'unclear';
  }
  for (const pat of PROHIBITS_SCRAPING_PATTERNS) {
    if (pat.test(text)) {
      return 'prohibits';
    }
  }
  return 'none';
}

function extractTosLinksFromHtml(html: string, baseOrigin: string): string[] {
  const candidates: string[] = [];
  const hrefRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let match: RegExpExecArray | null;
  while ((match = hrefRegex.exec(html)) !== null) {
    const href = match[1].trim();
    const label = stripHtmlToText(match[2]);
    if (!href || href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('javascript:')) {
      continue;
    }
    if (/(terms|conditions|tos|agb|nutzungsbedingungen|legal-notice)/i.test(`${href} ${label}`)) {
      try {
        const resolved = new URL(href, baseOrigin);
        if (resolved.hostname.replace(/^www\./, '') === new URL(baseOrigin).hostname.replace(/^www\./, '')) {
          candidates.push(resolved.toString());
        }
      } catch {
        // Ignore malformed relative href
      }
    }
  }
  return Array.from(new Set(candidates));
}

function detectPlatformFromHtml(html: string): VendorPlatform {
  if (/cdn\.shopify\.com|Shopify\.theme|shopify-section/i.test(html)) return 'shopify';
  if (/wp-content\/plugins\/woocommerce|woocommerce-page/i.test(html)) return 'woocommerce';
  if (html.trim().length > 100) return 'html';
  return 'unknown';
}

export async function auditVendorCompliance(
  vendor: SeedVendorSpec,
  opts: {
    fetchFn?: CompliantFetchFn;
    minIntervalMs?: number;
  } = {}
): Promise<VendorComplianceRecord> {
  const nowIso = new Date().toISOString();
  const fetchFn = opts.fetchFn ?? fetch;
  const minIntervalMs = opts.minIntervalMs ?? 2000;

  if (!vendor.domain) {
    return {
      vendorId: vendor.id,
      name: vendor.name,
      domain: null,
      country: vendor.country,
      shipsTo: [...vendor.shipsTo],
      platform: 'unknown',
      status: 'manual_or_feed',
      robotsTxtRaw: '',
      robotsAllowsPaths: false,
      crawlDelay: null,
      tosUrl: null,
      tosScrapingClause: 'unclear',
      checkedAtIso: nowIso,
      checkedBy: 'automated_audit',
      notes: vendor.notes ?? 'No vendor domain known — manual/feed onboarding only.',
    };
  }

  const baseOrigin = `https://${vendor.domain}`;
  const notes: string[] = [];

  // 1. Fetch robots.txt directly (no disallow check on robots.txt itself)
  let robotsTxtRaw = '';
  let parsedRobots: ParsedRobots = parseRobotsTxt('');
  let blocked = false;
  let effectiveOrigin = baseOrigin;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    const robotsRes = await fetchFn(`${baseOrigin}/robots.txt`, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'User-Agent': BOT_USER_AGENT },
    }).finally(() => clearTimeout(timer));

    if (robotsRes.url) {
      try {
        effectiveOrigin = new URL(robotsRes.url).origin;
      } catch {
        // ignore
      }
    }

    const robotsText = await robotsRes.text();
    if (robotsRes.status === 401 || robotsRes.status === 403 || /just a moment|captcha|cf-chl/i.test(robotsText)) {
      blocked = true;
      notes.push(`robots.txt challenge/block (HTTP ${robotsRes.status})`);
    } else if (robotsRes.ok && !/<html/i.test(robotsText.slice(0, 300))) {
      robotsTxtRaw = robotsText;
      parsedRobots = parseRobotsTxt(robotsText, 'CryptoMiningDealsBot');
    } else {
      notes.push(`robots.txt absent or non-text (HTTP ${robotsRes.status})`);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    notes.push(`robots.txt fetch failed: ${msg}`);
  }

  if (blocked) {
    return {
      vendorId: vendor.id,
      name: vendor.name,
      domain: vendor.domain,
      country: vendor.country,
      shipsTo: [...vendor.shipsTo],
      platform: 'unknown',
      status: 'blocked',
      robotsTxtRaw,
      robotsAllowsPaths: false,
      crawlDelay: parsedRobots.crawlDelaySec,
      tosUrl: null,
      tosScrapingClause: 'unclear',
      checkedAtIso: nowIso,
      checkedBy: 'automated_audit',
      notes: notes.join(' | '),
    };
  }

  // 2. Detect Platform & fetch Homepage if allowed
  let platform: VendorPlatform = 'unknown';
  let homepageHtml = '';
  const homeRes = await compliantGet({
    url: `${effectiveOrigin}/`,
    parsedRobots,
    fetchFn,
    minIntervalMs,
  });

  if (homeRes.blocked) {
    blocked = true;
    notes.push(homeRes.reason ?? 'Homepage blocked');
  } else if (homeRes.allowed && homeRes.status >= 200 && homeRes.status < 400) {
    homepageHtml = homeRes.body;
    platform = detectPlatformFromHtml(homepageHtml);
    if (homeRes.finalUrl) {
      try {
        effectiveOrigin = new URL(homeRes.finalUrl).origin;
      } catch {
        // ignore
      }
    }
  } else if (!homeRes.allowed) {
    notes.push('Root / disallowed by robots.txt');
  }

  if (!blocked && (platform === 'unknown' || platform === 'html')) {
    const shopifyRes = await compliantGet({
      url: `${effectiveOrigin}/products.json`,
      parsedRobots,
      fetchFn,
      minIntervalMs,
    });
    if (shopifyRes.blocked) {
      blocked = true;
      notes.push(shopifyRes.reason ?? '/products.json blocked');
    } else if (shopifyRes.allowed && shopifyRes.status === 200 && /"products"\s*:\s*\[/.test(shopifyRes.body)) {
      platform = 'shopify';
    }
  }

  if (!blocked && (platform === 'unknown' || platform === 'html')) {
    for (const wcPath of ['/wp-json/wc/store/v1/products', '/wp-json/wc/store/products']) {
      const wcRes = await compliantGet({
        url: `${effectiveOrigin}${wcPath}`,
        parsedRobots,
        fetchFn,
        minIntervalMs,
      });
      if (wcRes.blocked) {
        blocked = true;
        notes.push(wcRes.reason ?? `${wcPath} blocked`);
        break;
      }
      if (wcRes.allowed && wcRes.status === 200 && wcRes.body.trim().startsWith('[')) {
        platform = 'woocommerce';
        break;
      }
    }
  }

  // Evaluate whether target platform path is permitted by robots.txt
  const targetPathsByPlatform: Record<VendorPlatform, string[]> = {
    shopify: ['/products.json', '/products'],
    woocommerce: ['/wp-json/wc/store/v1/products', '/wp-json/wc/store/products', '/sitemap_index.xml'],
    html: ['/'],
    unknown: ['/'],
  };
  const robotsAllowsPaths = targetPathsByPlatform[platform].some((p) =>
    isPathAllowedByRobots(parsedRobots, p)
  );

  // 3. Locate and classify Terms of Service / AGB
  let tosUrl: string | null = null;
  let tosClause: TosScrapingClause = 'unclear';

  if (!blocked) {
    const discoveredTos = extractTosLinksFromHtml(homepageHtml, effectiveOrigin);
    const defaultTosCandidates = [
      '/policies/terms-of-service',
      '/pages/terms-of-service',
      '/pages/terms-and-conditions',
      '/terms-of-service',
      '/terms-and-conditions',
      '/terms',
      '/agb',
    ].map((p) => `${effectiveOrigin}${p}`);

    const allTosCandidates = Array.from(new Set([...discoveredTos, ...defaultTosCandidates])).slice(
      0,
      5
    );

    for (const candidateUrl of allTosCandidates) {
      const tosRes = await compliantGet({
        url: candidateUrl,
        parsedRobots,
        fetchFn,
        minIntervalMs,
      });
      if (tosRes.blocked) {
        blocked = true;
        notes.push(`ToS fetch blocked (${candidateUrl})`);
        break;
      }
      if (tosRes.allowed && tosRes.status === 200) {
        const clause = classifyTosText(tosRes.body);
        if (clause !== 'unclear' || stripHtmlToText(tosRes.body).length >= 300) {
          tosUrl = tosRes.finalUrl || candidateUrl;
          tosClause = clause;
          break;
        }
      }
    }

    if (!tosUrl && !blocked) {
      notes.push('ToS/AGB URL not found or unreadable -> tos_scraping_clause=unclear');
    }
  }

  let finalStatus: VendorStatus = 'listed';
  if (blocked) {
    finalStatus = 'blocked';
  } else if (!robotsAllowsPaths || tosClause === 'prohibits' || tosClause === 'unclear') {
    finalStatus = 'manual_or_feed';
  }

  notes.push(`platform=${platform}`, `robotsAllows=${robotsAllowsPaths}`, `tos=${tosClause}`);

  return {
    vendorId: vendor.id,
    name: vendor.name,
    domain: vendor.domain,
    country: vendor.country,
    shipsTo: [...vendor.shipsTo],
    platform,
    status: finalStatus,
    robotsTxtRaw,
    robotsAllowsPaths,
    crawlDelay: parsedRobots.crawlDelaySec,
    tosUrl,
    tosScrapingClause: tosClause,
    checkedAtIso: nowIso,
    checkedBy: 'automated_audit',
    notes: notes.join(' | '),
  };
}

export async function runAndPersistComplianceAudit(env: {
  SUPABASE_URL?: string;
  PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
}, opts?: { minIntervalMs?: number }): Promise<VendorComplianceRecord[]> {
  const supabaseUrl = env.SUPABASE_URL || env.PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL (or PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const records: VendorComplianceRecord[] = [];
  for (const vendor of PHASE3_VENDOR_SEED_25) {
    const rec = await auditVendorCompliance(vendor, {
      minIntervalMs: opts?.minIntervalMs ?? 2000,
    });
    records.push(rec);

    const { error: vErr } = await admin.from('vendors').upsert(
      {
        id: rec.vendorId,
        name: rec.name,
        domain: rec.domain,
        country: rec.country,
        ships_to: rec.shipsTo,
        platform: rec.platform,
        status: rec.status,
        scrape_config: { defaultCurrency: vendor.defaultCurrency },
        updated_at: rec.checkedAtIso,
      },
      { onConflict: 'id' }
    );
    if (vErr) {
      throw new Error(`Failed upserting vendor ${rec.vendorId}: ${vErr.message}`);
    }

    const { error: cErr } = await admin.from('vendor_compliance').upsert(
      {
        vendor_id: rec.vendorId,
        robots_txt_raw: rec.robotsTxtRaw,
        robots_allows_paths: rec.robotsAllowsPaths,
        crawl_delay: rec.crawlDelay,
        tos_url: rec.tosUrl,
        tos_scraping_clause: rec.tosScrapingClause,
        checked_at: rec.checkedAtIso,
        checked_by: rec.checkedBy,
        notes: rec.notes,
      },
      { onConflict: 'vendor_id' }
    );
    if (cErr) {
      throw new Error(`Failed upserting vendor_compliance ${rec.vendorId}: ${cErr.message}`);
    }
  }

  return records;
}
