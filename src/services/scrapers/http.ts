import {
  assertBtMinersUrlRobotsCompliant,
  classifyHttpFeedStatus,
} from './index';
import { isPathAllowedByRobots, type ParsedRobots } from './robotsParser';

export const BOT_USER_AGENT =
  'CryptoMiningDealsBot/1.0 (+https://cryptominingdeals.com/bot)';

export const MIN_REQUEST_INTERVAL_MS = 2000;
export const DEFAULT_SCRAPE_TIMEOUT_MS = 12000;

export type CompliantFetchFn = (
  input: string | URL,
  init?: RequestInit
) => Promise<Response>;

export interface CompliantHttpResult {
  allowed: boolean;
  blocked: boolean;
  status: number;
  finalUrl: string;
  body: string;
  reason?: string;
}

const domainLastRequestMap = new Map<string, number>();

export async function waitDomainRateLimit(
  domain: string,
  minIntervalMs: number = MIN_REQUEST_INTERVAL_MS
): Promise<void> {
  if (minIntervalMs <= 0) return;
  const cleanDomain = domain.toLowerCase().replace(/^www\./, '');
  const now = Date.now();
  const prev = domainLastRequestMap.get(cleanDomain) ?? 0;
  const waitMs = prev + minIntervalMs - now;
  if (waitMs > 0) {
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
  domainLastRequestMap.set(cleanDomain, Date.now());
}

/**
 * Executes a strictly compliant HTTP GET:
 * - Verifies robots.txt BEFORE calling fetchFn (0 requests if disallowed)
 * - Enforces >= 2s rate limit per domain
 * - Sends CryptoMiningDealsBot/1.0 User-Agent
 * - Never retries or bypasses HTTP 401/403/CAPTCHA/Cloudflare challenges
 */
export async function compliantGet(opts: {
  url: string;
  parsedRobots: ParsedRobots;
  fetchFn?: CompliantFetchFn;
  minIntervalMs?: number;
  timeoutMs?: number;
  acceptHeader?: string;
}): Promise<CompliantHttpResult> {
  const {
    url,
    parsedRobots,
    fetchFn = fetch,
    minIntervalMs = MIN_REQUEST_INTERVAL_MS,
    timeoutMs = DEFAULT_SCRAPE_TIMEOUT_MS,
    acceptHeader = 'application/json,text/html;q=0.9,*/*;q=0.8',
  } = opts;

  const btCheck = assertBtMinersUrlRobotsCompliant(url);
  if (!btCheck.compliant) {
    return {
      allowed: false,
      blocked: false,
      status: 0,
      finalUrl: url,
      body: '',
      reason: btCheck.reason ?? 'robots_disallowed',
    };
  }

  if (!isPathAllowedByRobots(parsedRobots, url)) {
    return {
      allowed: false,
      blocked: false,
      status: 0,
      finalUrl: url,
      body: '',
      reason: `Disallowed by robots.txt for URL: ${url}`,
    };
  }

  const parsedUrl = new URL(url);
  const effectiveInterval = Math.max(
    minIntervalMs,
    (parsedRobots.crawlDelaySec ?? 0) * 1000
  );
  await waitDomainRateLimit(parsedUrl.hostname, effectiveInterval);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchFn(url, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': BOT_USER_AGENT,
        Accept: acceptHeader,
      },
    });

    const body = await res.text();
    const classification = classifyHttpFeedStatus(res.status, body);

    if (classification === 'locked' || classification === 'blocked') {
      return {
        allowed: true,
        blocked: true,
        status: res.status,
        finalUrl: res.url || url,
        body,
        reason: `Storefront challenge/block (HTTP ${res.status}, classification=${classification})`,
      };
    }

    return {
      allowed: true,
      blocked: false,
      status: res.status,
      finalUrl: res.url || url,
      body,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[scrapers/http] Fetch failed for ${url}:`, err);
    return {
      allowed: true,
      blocked: false,
      status: 0,
      finalUrl: url,
      body: '',
      reason: msg,
    };
  } finally {
    clearTimeout(timer);
  }
}
