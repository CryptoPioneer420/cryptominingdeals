import { createClient } from '@supabase/supabase-js';
import type { LiveOracleSnapshot } from '@/core/profitability';
import { calculateDifficultyFromBits, ORACLE_TIMEOUT_LIMITS } from './index';

export interface LiveFetcherEnv {
  SUPABASE_URL?: string;
  PUBLIC_SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  COINGECKO_API_KEY?: string;
  [key: string]: unknown;
}

const TEXT_ENCODER = new TextEncoder();

async function sha256Hex(content: string): Promise<string> {
  const bytes = TEXT_ENCODER.encode(content);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function fetchJsonWithTimeout(
  url: string,
  headers: Record<string, string> = {},
  timeoutMs: number = ORACLE_TIMEOUT_LIMITS.REQUEST_TIMEOUT_MS
): Promise<{ ok: boolean; status: number; rawBody: string; sha256: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CryptoMiningDeals-OracleCron/1.0',
        ...headers,
      },
    });
    const rawBody = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      rawBody,
      sha256: await sha256Hex(rawBody),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[liveFetcher] Fetch error for ${url}:`, err);
    return {
      ok: false,
      status: 0,
      rawBody: msg,
      sha256: await sha256Hex(msg),
    };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchTextWithTimeout(
  url: string,
  timeoutMs: number = ORACLE_TIMEOUT_LIMITS.REQUEST_TIMEOUT_MS
): Promise<{ ok: boolean; status: number; rawBody: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': 'CryptoMiningDeals-OracleCron/1.0' },
    });
    return { ok: res.ok, status: res.status, rawBody: await res.text() };
  } catch (err) {
    console.error(`[liveFetcher] Text fetch error for ${url}:`, err);
    return { ok: false, status: 0, rawBody: '' };
  } finally {
    clearTimeout(timer);
  }
}

function getBtcBlockSubsidy(height: number | null): number | null {
  if (typeof height !== 'number' || !Number.isFinite(height) || height < 0) return null;
  const halvings = Math.floor(height / 210_000);
  if (halvings >= 64) return 0;
  return 50 / Math.pow(2, halvings);
}

function getLtcBlockSubsidy(height: number | null): number | null {
  if (typeof height !== 'number' || !Number.isFinite(height) || height < 0) return null;
  const halvings = Math.floor(height / 840_000);
  if (halvings >= 64) return 0;
  return 50 / Math.pow(2, halvings);
}

function getDogeBlockSubsidy(height: number | null): number | null {
  if (typeof height !== 'number' || !Number.isFinite(height) || height < 0) return null;
  if (height >= 600_000) return 10_000;
  return null;
}

/**
 * Fetches live market prices, network difficulties, and ECB FX rates from
 * license-clean public APIs:
 * - CoinGecko (BTC/LTC/DOGE USD prices, requires attribution)
 * - mempool.space (BTC difficulty & tip height/hash)
 * - litecoinspace.org (LTC difficulty & tip height)
 * - BlockCypher (DOGE header bits -> deterministic difficulty)
 * - Frankfurter (ECB reference FX rates USD -> EUR, GBP, CNY)
 */
export async function fetchLiveOracleSnapshot(
  env: LiveFetcherEnv = {}
): Promise<LiveOracleSnapshot> {
  const nowMs = Date.now();
  const fetchedAtIso = new Date(nowMs).toISOString();

  const cgHeaders: Record<string, string> = {};
  if (typeof env.COINGECKO_API_KEY === 'string' && env.COINGECKO_API_KEY.trim()) {
    cgHeaders['x-cg-demo-api-key'] = env.COINGECKO_API_KEY.trim();
  }

  const [cgRes, mp3dRes, mpHeightRes, mpHashRes, ltc3dRes, ltcHeightRes, dogeMainRes, fxRes] =
    await Promise.all([
      fetchJsonWithTimeout(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,litecoin,dogecoin&vs_currencies=usd&include_last_updated_at=true',
        cgHeaders
      ),
      fetchJsonWithTimeout('https://mempool.space/api/v1/mining/hashrate/3d'),
      fetchTextWithTimeout('https://mempool.space/api/blocks/tip/height'),
      fetchTextWithTimeout('https://mempool.space/api/blocks/tip/hash'),
      fetchJsonWithTimeout('https://litecoinspace.org/api/v1/mining/hashrate/3d'),
      fetchTextWithTimeout('https://litecoinspace.org/api/blocks/tip/height'),
      fetchJsonWithTimeout('https://api.blockcypher.com/v1/doge/main'),
      fetchJsonWithTimeout('https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR,GBP,CNY'),
    ]);

  // 1. CoinGecko USD prices
  let btcPriceUsd: number | null = null;
  let ltcPriceUsd: number | null = null;
  let dogePriceUsd: number | null = null;
  let cgUpdatedIso: string | null = null;

  if (cgRes.ok) {
    try {
      const cg = JSON.parse(cgRes.rawBody) as Record<
        string,
        { usd?: number; last_updated_at?: number }
      >;
      if (typeof cg.bitcoin?.usd === 'number' && cg.bitcoin.usd > 0) btcPriceUsd = cg.bitcoin.usd;
      if (typeof cg.litecoin?.usd === 'number' && cg.litecoin.usd > 0) ltcPriceUsd = cg.litecoin.usd;
      if (typeof cg.dogecoin?.usd === 'number' && cg.dogecoin.usd > 0) {
        dogePriceUsd = cg.dogecoin.usd;
      }
      const maxTs = Math.max(
        cg.bitcoin?.last_updated_at ?? 0,
        cg.litecoin?.last_updated_at ?? 0,
        cg.dogecoin?.last_updated_at ?? 0
      );
      if (maxTs > 0) {
        cgUpdatedIso = new Date(maxTs * 1000).toISOString();
      }
    } catch (err) {
      console.error('[liveFetcher] Failed parsing CoinGecko response:', err);
    }
  }

  // 2. BTC network (mempool.space)
  let btcDifficulty: number | null = null;
  if (mp3dRes.ok) {
    try {
      const mp = JSON.parse(mp3dRes.rawBody) as { currentDifficulty?: number };
      if (typeof mp.currentDifficulty === 'number' && mp.currentDifficulty > 0) {
        btcDifficulty = mp.currentDifficulty;
      }
    } catch (err) {
      console.error('[liveFetcher] Failed parsing mempool.space 3d response:', err);
    }
  }
  const btcHeightParsed = mpHeightRes.ok ? Number.parseInt(mpHeightRes.rawBody.trim(), 10) : NaN;
  const btcBlockHeight =
    Number.isFinite(btcHeightParsed) && btcHeightParsed > 0 ? btcHeightParsed : null;
  const btcBlockHash = mpHashRes.ok && mpHashRes.rawBody.trim() ? mpHashRes.rawBody.trim() : null;
  const btcBlockReward = getBtcBlockSubsidy(btcBlockHeight);

  // 3. LTC network (litecoinspace.org)
  let ltcDifficulty: number | null = null;
  if (ltc3dRes.ok) {
    try {
      const lt = JSON.parse(ltc3dRes.rawBody) as { currentDifficulty?: number };
      if (typeof lt.currentDifficulty === 'number' && lt.currentDifficulty > 0) {
        ltcDifficulty = lt.currentDifficulty;
      }
    } catch (err) {
      console.error('[liveFetcher] Failed parsing litecoinspace.org 3d response:', err);
    }
  }
  const ltcHeightParsed = ltcHeightRes.ok ? Number.parseInt(ltcHeightRes.rawBody.trim(), 10) : NaN;
  const ltcBlockHeight =
    Number.isFinite(ltcHeightParsed) && ltcHeightParsed > 0 ? ltcHeightParsed : null;
  const ltcBlockReward = getLtcBlockSubsidy(ltcBlockHeight);

  // 4. DOGE network (BlockCypher header bits -> deterministic difficulty)
  let dogeDifficulty: number | null = null;
  let dogeBlockHeight: number | null = null;
  let dogeBlockHash: string | null = null;
  if (dogeMainRes.ok) {
    try {
      const bcy = JSON.parse(dogeMainRes.rawBody) as {
        height?: number;
        hash?: string;
        latest_url?: string;
      };
      if (typeof bcy.height === 'number' && bcy.height > 0) dogeBlockHeight = bcy.height;
      if (typeof bcy.hash === 'string' && bcy.hash) dogeBlockHash = bcy.hash;
      if (typeof bcy.latest_url === 'string' && bcy.latest_url.startsWith('https://')) {
        const hdrRes = await fetchJsonWithTimeout(bcy.latest_url);
        if (hdrRes.ok) {
          const hdr = JSON.parse(hdrRes.rawBody) as { bits?: number; height?: number; hash?: string };
          if (typeof hdr.bits === 'number' && hdr.bits > 0) {
            dogeDifficulty = calculateDifficultyFromBits(hdr.bits);
          }
          if (typeof hdr.height === 'number' && hdr.height > 0) dogeBlockHeight = hdr.height;
          if (typeof hdr.hash === 'string' && hdr.hash) dogeBlockHash = hdr.hash;
        }
      }
    } catch (err) {
      console.error('[liveFetcher] Failed parsing BlockCypher DOGE response:', err);
    }
  }
  const dogeBlockReward = getDogeBlockSubsidy(dogeBlockHeight);

  // 5. ECB Reference FX Rates via Frankfurter API
  const fxRates: LiveOracleSnapshot['fxRates'] = { USD: 1 };
  let fxUpdatedAtIso: string | null = null;
  if (fxRes.ok) {
    try {
      const fx = JSON.parse(fxRes.rawBody) as {
        date?: string;
        rates?: { EUR?: number; GBP?: number; CNY?: number };
      };
      if (typeof fx.rates?.EUR === 'number' && fx.rates.EUR > 0) fxRates.EUR = fx.rates.EUR;
      if (typeof fx.rates?.GBP === 'number' && fx.rates.GBP > 0) fxRates.GBP = fx.rates.GBP;
      if (typeof fx.rates?.CNY === 'number' && fx.rates.CNY > 0) fxRates.CNY = fx.rates.CNY;
      if (typeof fx.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fx.date)) {
        fxUpdatedAtIso = `${fx.date}T16:00:00.000Z`;
      }
    } catch (err) {
      console.error('[liveFetcher] Failed parsing Frankfurter FX response:', err);
    }
  }

  const btcOk =
    btcPriceUsd !== null && btcDifficulty !== null && btcBlockReward !== null;
  const scryptOk =
    ltcPriceUsd !== null &&
    ltcDifficulty !== null &&
    ltcBlockReward !== null &&
    dogePriceUsd !== null &&
    dogeDifficulty !== null &&
    dogeBlockReward !== null;

  const freshnessStatus = btcOk && scryptOk ? 'fresh' : btcOk || scryptOk ? 'stale' : 'failed';
  const snapshotId = `live-cron-${nowMs}`;

  const corePayload = {
    snapshotId,
    fetchedAtIso,
    btc: {
      priceUsd: btcPriceUsd,
      difficulty: btcDifficulty,
      blockReward: btcBlockReward,
      blockHeight: btcBlockHeight,
      blockHash: btcBlockHash,
      source: 'mempool.space+coingecko',
    },
    ltc: {
      priceUsd: ltcPriceUsd,
      difficulty: ltcDifficulty,
      blockReward: ltcBlockReward,
      blockHeight: ltcBlockHeight,
      source: 'litecoinspace.org+coingecko',
    },
    doge: {
      priceUsd: dogePriceUsd,
      difficulty: dogeDifficulty,
      blockReward: dogeBlockReward,
      blockHeight: dogeBlockHeight,
      blockHash: dogeBlockHash,
      source: 'blockcypher_bits+coingecko',
    },
    fxRates,
    fxSource: fxRes.ok ? 'frankfurter.dev (ECB)' : null,
    fxUpdatedAtIso,
  };

  const responseSha256 = await sha256Hex(JSON.stringify(corePayload));

  return {
    snapshotId,
    mode: 'LIVE_CRON',
    fetchedAtIso,
    sourceUpdatedAtIso: cgUpdatedIso ?? fetchedAtIso,
    freshnessStatus,
    responseSha256,
    ...corePayload,
  };
}

export async function fetchAndPersistLiveOracleSnapshot(
  env: LiveFetcherEnv
): Promise<{ snapshot: LiveOracleSnapshot; persisted: boolean }> {
  const snapshot = await fetchLiveOracleSnapshot(env);

  const supabaseUrl = env.SUPABASE_URL || env.PUBLIC_SUPABASE_URL;
  const serviceRoleKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      'Missing SUPABASE_URL (or PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY for oracle persistence.'
    );
  }

  const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });

  const { error } = await supabaseAdmin.from('oracle_snapshots').insert({
    snapshot_id: snapshot.snapshotId,
    mode: snapshot.mode,
    fetched_at: snapshot.fetchedAtIso,
    source_updated_at: snapshot.sourceUpdatedAtIso,
    freshness_status: snapshot.freshnessStatus,
    btc_price_usd: snapshot.btc.priceUsd,
    btc_difficulty: snapshot.btc.difficulty,
    btc_block_reward: snapshot.btc.blockReward,
    btc_block_height: snapshot.btc.blockHeight,
    btc_block_hash: snapshot.btc.blockHash,
    ltc_price_usd: snapshot.ltc.priceUsd,
    ltc_difficulty: snapshot.ltc.difficulty,
    ltc_block_reward: snapshot.ltc.blockReward,
    ltc_block_height: snapshot.ltc.blockHeight,
    doge_price_usd: snapshot.doge.priceUsd,
    doge_difficulty: snapshot.doge.difficulty,
    doge_block_reward: snapshot.doge.blockReward,
    doge_block_height: snapshot.doge.blockHeight,
    doge_block_hash: snapshot.doge.blockHash,
    fx_rates: snapshot.fxRates,
    fx_source: snapshot.fxSource,
    fx_updated_at: snapshot.fxUpdatedAtIso,
    sources: {
      prices: 'CoinGecko Simple Price (attribution required)',
      btc: 'mempool.space',
      ltc: 'litecoinspace.org',
      doge: 'BlockCypher (nBits difficulty)',
      fx: 'api.frankfurter.dev (ECB)',
    },
    payload: snapshot,
    response_sha256: snapshot.responseSha256,
  });

  if (error) {
    throw new Error(`Failed inserting oracle_snapshots row: ${error.message}`);
  }

  return { snapshot, persisted: true };
}
