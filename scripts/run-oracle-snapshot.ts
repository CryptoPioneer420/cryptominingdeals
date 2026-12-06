import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createClient } from '@supabase/supabase-js';
import {
  evaluatePriceOraclePair,
  evaluateBtcNetworkStats,
  evaluateLtcNetworkStats,
  evaluateDogeNetworkStats,
  BtcLtcStateTransitionGuard,
  ORACLE_TIMEOUT_LIMITS,
  type QualifiedPriceSnapshot,
  type QualifiedNetworkSnapshot,
  type RawPriceFeedObservation,
  type RawBtcNetworkObservation,
  type RawLtcNetworkObservation,
  type RawDogeNetworkObservation,
} from '../src/services/oracles';
import { BTC_SOLO_REFERENCE_DIFFICULTY } from '../src/utils/calculations';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

export interface OracleSnapshotFileEnvelope {
  snapshot_id: string;
  mode: 'OFFLINE_FIXTURE' | 'SINGLE_SHOT_LIVE_SAMPLE';
  generated_at_iso: string;
  response_sha256: string;
  block_height: number | null;
  block_hash: string | null;
  freshness_status: string;
  source_updated_at: string | null;
  prices: {
    BTC: QualifiedPriceSnapshot;
    LTC: QualifiedPriceSnapshot;
    DOGE: QualifiedPriceSnapshot;
  };
  networks: {
    BTC: QualifiedNetworkSnapshot;
    LTC: QualifiedNetworkSnapshot;
    DOGE: QualifiedNetworkSnapshot;
  };
}

function sha256Hex(content: string): string {
  return crypto.createHash('sha256').update(content, 'utf-8').digest('hex');
}

async function fetchWithTimeout(
  url: string,
  timeoutMs: number = ORACLE_TIMEOUT_LIMITS.REQUEST_TIMEOUT_MS
): Promise<{ ok: boolean; status: number; rawBody: string; sha256: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'CryptoMiningDeals-Phase16-SingleShotAudit/2.0',
      },
    });
    const rawBody = await res.text();
    return {
      ok: res.ok,
      status: res.status,
      rawBody,
      sha256: sha256Hex(rawBody),
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      status: 0,
      rawBody: msg,
      sha256: sha256Hex(msg),
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Deterministic Phase-1.5 Reference Fixture Snapshot Generator (Default Mode)
 */
export function buildOfflineFixtureOracleSnapshot(
  referenceNowMs: number = Date.parse('2026-11-05T19:16:00Z')
): OracleSnapshotFileEnvelope {
  const fetchedAtMs = referenceNowMs - 30 * 1000; // 30s fresh within reference window

  const btcPrice = evaluatePriceOraclePair({
    coin: 'BTC',
    primaryCg: {
      provider: 'coingecko',
      coin: 'BTC',
      quoteCurrency: 'USD',
      priceUsd: 69450.0,
      fetchedAtMs,
      sourceUpdatedAtMs: fetchedAtMs,
      responseSha256: sha256Hex('fixture:cg:btc:69450.0'),
    },
    secondaryKraken: {
      provider: 'kraken',
      coin: 'BTC',
      quoteCurrency: 'USD',
      priceUsd: 69420.0,
      fetchedAtMs,
      sourceUpdatedAtMs: fetchedAtMs,
      responseSha256: sha256Hex('fixture:kraken:btc:69420.0'),
    },
    nowMs: referenceNowMs,
    mode: 'OFFLINE_FIXTURE',
  });

  const ltcPrice = evaluatePriceOraclePair({
    coin: 'LTC',
    primaryCg: {
      provider: 'coingecko',
      coin: 'LTC',
      quoteCurrency: 'USD',
      priceUsd: 72.4,
      fetchedAtMs,
      sourceUpdatedAtMs: fetchedAtMs,
      responseSha256: sha256Hex('fixture:cg:ltc:72.4'),
    },
    secondaryKraken: {
      provider: 'kraken',
      coin: 'LTC',
      quoteCurrency: 'USD',
      priceUsd: 72.35,
      fetchedAtMs,
      sourceUpdatedAtMs: fetchedAtMs,
      responseSha256: sha256Hex('fixture:kraken:ltc:72.35'),
    },
    nowMs: referenceNowMs,
    mode: 'OFFLINE_FIXTURE',
  });

  const dogePrice = evaluatePriceOraclePair({
    coin: 'DOGE',
    primaryCg: {
      provider: 'coingecko',
      coin: 'DOGE',
      quoteCurrency: 'USD',
      priceUsd: 0.162,
      fetchedAtMs,
      sourceUpdatedAtMs: fetchedAtMs,
      responseSha256: sha256Hex('fixture:cg:doge:0.162'),
    },
    secondaryKraken: {
      provider: 'kraken',
      coin: 'DOGE',
      quoteCurrency: 'USD',
      priceUsd: 0.1618,
      fetchedAtMs,
      sourceUpdatedAtMs: fetchedAtMs,
      responseSha256: sha256Hex('fixture:kraken:doge:0.1618'),
    },
    nowMs: referenceNowMs,
    mode: 'OFFLINE_FIXTURE',
  });

  // Pre-seeded 2-round confirmed state guard for the deterministic reference snapshot
  const btcGuard = new BtcLtcStateTransitionGuard('OFFLINE_FIXTURE', {
    difficulty: BTC_SOLO_REFERENCE_DIFFICULTY,
    blockReward: 3.125,
    lastWtmBlockHeight: 922371,
    lastWtmTimestampMs: fetchedAtMs - 180_000,
    confirmedAtMs: fetchedAtMs - 180_000,
  });

  const btcNet = evaluateBtcNetworkStats({
    observation: {
      mempool: {
        currentDifficulty: BTC_SOLO_REFERENCE_DIFFICULTY,
        fetchedAtMs,
        responseSha256: sha256Hex(`fixture:mempool:btc:${BTC_SOLO_REFERENCE_DIFFICULTY}`),
      },
      whatToMine: {
        difficulty: BTC_SOLO_REFERENCE_DIFFICULTY,
        blockReward: 3.125,
        lastBlock: 922371,
        timestampMs: fetchedAtMs,
        fetchedAtMs,
        responseSha256: sha256Hex('fixture:wtm:btc:922371'),
      },
    },
    nowMs: referenceNowMs,
    mode: 'OFFLINE_FIXTURE',
    transitionGuard: btcGuard,
  });

  const ltcGuard = new BtcLtcStateTransitionGuard('OFFLINE_FIXTURE', {
    difficulty: 45120000,
    blockReward: 6.25,
    lastWtmBlockHeight: 2804110,
    lastWtmTimestampMs: fetchedAtMs - 180_000,
    confirmedAtMs: fetchedAtMs - 180_000,
  });

  const ltcNet = evaluateLtcNetworkStats({
    observation: {
      litecoinspace: {
        currentDifficulty: 45120000,
        fetchedAtMs,
        responseSha256: sha256Hex('fixture:litecoinspace:ltc:45120000'),
      },
      whatToMine: {
        difficulty: 45120000,
        blockReward: 6.25,
        lastBlock: 2804110,
        timestampMs: fetchedAtMs,
        fetchedAtMs,
        responseSha256: sha256Hex('fixture:wtm:ltc:2804110'),
      },
      blockCypher: {
        height: 2804111, // delta = 1 (in [0, 2])
        fetchedAtMs,
        responseSha256: sha256Hex('fixture:blockcypher:ltc:2804111'),
      },
    },
    nowMs: referenceNowMs,
    mode: 'OFFLINE_FIXTURE',
    transitionGuard: ltcGuard,
  });

  // DOGE reference fixture #6445352 with nBits = 427209881 -> D = 36181164.494567186
  const dogeNet = evaluateDogeNetworkStats({
    observation: {
      blockchair: {
        difficulty: 36181164.494567186,
        bestBlockHeight: 6445352,
        bestBlockHash: '642da85586cfef195fa8d80107bdde541ef7de1a10e9b39d08c55a0a24b83992',
        bestBlockTimeMs: fetchedAtMs,
        cacheSinceMs: fetchedAtMs,
        fetchedAtMs,
        responseSha256: sha256Hex('fixture:blockchair:doge:6445352'),
      },
      blockCypherHeader: {
        height: 6445352,
        hash: '642da85586cfef195fa8d80107bdde541ef7de1a10e9b39d08c55a0a24b83992',
        bits: 427209881,
        blockTimeMs: fetchedAtMs,
        fetchedAtMs,
        responseSha256: sha256Hex('fixture:blockcypher:doge:6445352:427209881'),
      },
    },
    nowMs: referenceNowMs,
    mode: 'OFFLINE_FIXTURE',
  });

  const combinedPayload = JSON.stringify({
    btcPrice,
    ltcPrice,
    dogePrice,
    btcNet,
    ltcNet,
    dogeNet,
  });

  return {
    snapshot_id: 'p16-fixture-922371-6445352',
    mode: 'OFFLINE_FIXTURE',
    generated_at_iso: new Date(referenceNowMs).toISOString(),
    response_sha256: sha256Hex(combinedPayload),
    block_height: btcNet.blockHeight,
    block_hash: dogeNet.blockHash,
    freshness_status: btcNet.status,
    source_updated_at: btcNet.sourceUpdatedAtIso,
    prices: {
      BTC: btcPrice,
      LTC: ltcPrice,
      DOGE: dogePrice,
    },
    networks: {
      BTC: btcNet,
      LTC: ltcNet,
      DOGE: dogeNet,
    },
  };
}

/**
 * Single-Shot Live Sample Mode (--live-sample)
 * Executes at most 1 single round against public endpoints with strict 8s timeout.
 */
export async function buildLiveSampleOracleSnapshot(): Promise<OracleSnapshotFileEnvelope> {
  const nowMs = Date.now();

  const [cgRes, krakenRes, mpBtcRes, wtmBtcRes, ltcSpaceRes, wtmLtcRes, bcyLtcRes, bcDogeRes, bcyDogeRes] =
    await Promise.all([
      fetchWithTimeout(
        'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,litecoin,dogecoin&vs_currencies=usd&include_last_updated_at=true'
      ),
      fetchWithTimeout('https://api.kraken.com/0/public/Ticker?pair=XXBTZUSD,XLTCZUSD,XDGUSD'),
      fetchWithTimeout('https://mempool.space/api/v1/difficulty-adjustment'),
      fetchWithTimeout('https://whattomine.com/coins/1.json'),
      fetchWithTimeout('https://litecoinspace.org/api/v1/difficulty-adjustment'),
      fetchWithTimeout('https://whattomine.com/coins/4.json'),
      fetchWithTimeout('https://api.blockcypher.com/v1/ltc/main'),
      fetchWithTimeout('https://api.blockchair.com/dogecoin/stats'),
      fetchWithTimeout('https://api.blockcypher.com/v1/doge/main'),
    ]);

  const fetchedAtMs = Date.now();

  let cgData: Record<string, { usd?: number; last_updated_at?: number }> = {};
  if (cgRes.ok) {
    try {
      cgData = JSON.parse(cgRes.rawBody);
    } catch {
      cgData = {};
    }
  }

  let krakenData: Record<string, { c?: [string] }> = {};
  if (krakenRes.ok) {
    try {
      const parsed = JSON.parse(krakenRes.rawBody);
      krakenData = parsed.result ?? {};
    } catch {
      krakenData = {};
    }
  }

  const makeCgObs = (
    coin: 'BTC' | 'LTC' | 'DOGE',
    cgKey: string
  ): RawPriceFeedObservation | null => {
    const entry = cgData[cgKey];
    if (!entry || typeof entry.usd !== 'number') return null;
    return {
      provider: 'coingecko',
      coin,
      quoteCurrency: 'USD',
      priceUsd: entry.usd,
      fetchedAtMs,
      sourceUpdatedAtMs: entry.last_updated_at ? entry.last_updated_at * 1000 : fetchedAtMs,
      responseSha256: cgRes.sha256,
    };
  };

  const makeKrakenObs = (
    coin: 'BTC' | 'LTC' | 'DOGE',
    pairKeys: string[]
  ): RawPriceFeedObservation | null => {
    for (const k of pairKeys) {
      const c = krakenData[k]?.c?.[0];
      if (c && Number.isFinite(Number(c))) {
        return {
          provider: 'kraken',
          coin,
          quoteCurrency: 'USD',
          priceUsd: Number(c),
          fetchedAtMs,
          sourceUpdatedAtMs: fetchedAtMs,
          responseSha256: krakenRes.sha256,
        };
      }
    }
    return null;
  };

  const btcPrice = evaluatePriceOraclePair({
    coin: 'BTC',
    primaryCg: makeCgObs('BTC', 'bitcoin'),
    secondaryKraken: makeKrakenObs('BTC', ['XXBTZUSD', 'XBTUSD']),
    nowMs: fetchedAtMs,
    mode: 'F03_STANDARD',
  });

  const ltcPrice = evaluatePriceOraclePair({
    coin: 'LTC',
    primaryCg: makeCgObs('LTC', 'litecoin'),
    secondaryKraken: makeKrakenObs('LTC', ['XLTCZUSD', 'LTCUSD']),
    nowMs: fetchedAtMs,
    mode: 'F03_STANDARD',
  });

  const dogePrice = evaluatePriceOraclePair({
    coin: 'DOGE',
    primaryCg: makeCgObs('DOGE', 'dogecoin'),
    secondaryKraken: makeKrakenObs('DOGE', ['XDGUSD', 'XXDGZUSD', 'DOGEUSD']),
    nowMs: fetchedAtMs,
    mode: 'F03_STANDARD',
  });

  // Parse BTC network
  const btcObs: RawBtcNetworkObservation = {};
  if (mpBtcRes.ok) {
    try {
      const mp = JSON.parse(mpBtcRes.rawBody);
      if (typeof mp.currentDifficulty === 'number' || typeof mp.previousRetarget === 'number') {
        btcObs.mempool = {
          currentDifficulty: Number(mp.currentDifficulty ?? 0),
          fetchedAtMs,
          responseSha256: mpBtcRes.sha256,
        };
      }
    } catch {
      // ignore
    }
  }
  if (wtmBtcRes.ok) {
    try {
      const wtm = JSON.parse(wtmBtcRes.rawBody);
      btcObs.whatToMine = {
        difficulty: Number(wtm.difficulty ?? 0),
        blockReward: Number(wtm.block_reward ?? 0),
        lastBlock: Number(wtm.last_block ?? 0),
        timestampMs: Number(wtm.timestamp ?? Math.floor(fetchedAtMs / 1000)) * 1000,
        fetchedAtMs,
        lagging: Boolean(wtm.lagging),
        responseSha256: wtmBtcRes.sha256,
      };
      // If mempool difficulty adjustment endpoint didn't expose currentDifficulty directly, keep WTM only if present
    } catch {
      // ignore
    }
  }
  const btcNet = evaluateBtcNetworkStats({
    observation: btcObs,
    nowMs: fetchedAtMs,
    mode: 'F03_STANDARD',
  });

  // Parse LTC network
  const ltcObs: RawLtcNetworkObservation = {};
  if (ltcSpaceRes.ok) {
    try {
      const ls = JSON.parse(ltcSpaceRes.rawBody);
      if (typeof ls.currentDifficulty === 'number') {
        ltcObs.litecoinspace = {
          currentDifficulty: ls.currentDifficulty,
          fetchedAtMs,
          responseSha256: ltcSpaceRes.sha256,
        };
      }
    } catch {
      // ignore
    }
  }
  if (wtmLtcRes.ok) {
    try {
      const wtm = JSON.parse(wtmLtcRes.rawBody);
      ltcObs.whatToMine = {
        difficulty: Number(wtm.difficulty ?? 0),
        blockReward: Number(wtm.block_reward ?? 0),
        lastBlock: Number(wtm.last_block ?? 0),
        timestampMs: Number(wtm.timestamp ?? Math.floor(fetchedAtMs / 1000)) * 1000,
        fetchedAtMs,
        lagging: Boolean(wtm.lagging),
        responseSha256: wtmLtcRes.sha256,
      };
    } catch {
      // ignore
    }
  }
  if (bcyLtcRes.ok) {
    try {
      const bcy = JSON.parse(bcyLtcRes.rawBody);
      if (typeof bcy.height === 'number') {
        ltcObs.blockCypher = {
          height: bcy.height,
          fetchedAtMs,
          responseSha256: bcyLtcRes.sha256,
        };
      }
    } catch {
      // ignore
    }
  }
  const ltcNet = evaluateLtcNetworkStats({
    observation: ltcObs,
    nowMs: fetchedAtMs,
    mode: 'F03_STANDARD',
  });

  // Parse DOGE network
  const dogeObs: RawDogeNetworkObservation = {};
  if (bcDogeRes.ok) {
    try {
      const bc = JSON.parse(bcDogeRes.rawBody);
      const data = bc.data ?? {};
      if (typeof data.difficulty === 'number' && typeof data.best_block_height === 'number') {
        dogeObs.blockchair = {
          difficulty: data.difficulty,
          bestBlockHeight: data.best_block_height,
          bestBlockHash: String(data.best_block_hash ?? ''),
          bestBlockTimeMs: Date.parse(`${data.best_block_time}Z`) || fetchedAtMs,
          fetchedAtMs,
          responseSha256: bcDogeRes.sha256,
        };
      }
    } catch {
      // ignore
    }
  }
  if (bcyDogeRes.ok) {
    try {
      const bcy = JSON.parse(bcyDogeRes.rawBody);
      if (typeof bcy.latest_url === 'string') {
        const headerRes = await fetchWithTimeout(bcy.latest_url);
        if (headerRes.ok) {
          const hdr = JSON.parse(headerRes.rawBody);
          if (typeof hdr.bits === 'number' && typeof hdr.height === 'number') {
            dogeObs.blockCypherHeader = {
              height: hdr.height,
              hash: String(hdr.hash ?? ''),
              bits: hdr.bits,
              blockTimeMs: Date.parse(hdr.time) || fetchedAtMs,
              fetchedAtMs,
              responseSha256: headerRes.sha256,
            };
          }
        }
      }
    } catch {
      // ignore
    }
  }
  const dogeNet = evaluateDogeNetworkStats({
    observation: dogeObs,
    nowMs: fetchedAtMs,
    mode: 'F03_STANDARD',
  });

  const combinedPayload = JSON.stringify({
    btcPrice,
    ltcPrice,
    dogePrice,
    btcNet,
    ltcNet,
    dogeNet,
  });

  return {
    snapshot_id: `p16-live-sample-${nowMs}`,
    mode: 'SINGLE_SHOT_LIVE_SAMPLE',
    generated_at_iso: new Date(nowMs).toISOString(),
    response_sha256: sha256Hex(combinedPayload),
    block_height: btcNet.blockHeight ?? dogeNet.blockHeight,
    block_hash: dogeNet.blockHash ?? btcNet.blockHash,
    freshness_status: btcNet.status,
    source_updated_at: btcNet.sourceUpdatedAtIso ?? dogeNet.sourceUpdatedAtIso,
    prices: {
      BTC: btcPrice,
      LTC: ltcPrice,
      DOGE: dogePrice,
    },
    networks: {
      BTC: btcNet,
      LTC: ltcNet,
      DOGE: dogeNet,
    },
  };
}

async function main() {
  const isLiveSample = process.argv.includes('--live-sample');
  const envelope = isLiveSample
    ? await buildLiveSampleOracleSnapshot()
    : buildOfflineFixtureOracleSnapshot();

  const outPath = path.join(ROOT_DIR, 'src', 'data', 'latest-oracle-snapshot.json');
  fs.writeFileSync(outPath, JSON.stringify(envelope, null, 2) + '\n', 'utf-8');

  const supabaseUrl = process.env.PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (supabaseUrl && serviceRoleKey) {
    const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    });
    await supabaseAdmin.from('oracle_snapshots').upsert(
      {
        snapshot_id: envelope.snapshot_id,
        mode: envelope.mode,
        payload: envelope,
        response_sha256: envelope.response_sha256,
        created_at: envelope.generated_at_iso,
      },
      { onConflict: 'snapshot_id' }
    );
  }

  console.log('=== [run-oracle-snapshot] Snapshot Generated ===');
  console.log(`Mode:             ${envelope.mode}`);
  console.log(`Snapshot ID:      ${envelope.snapshot_id}`);
  console.log(`Response SHA-256: ${envelope.response_sha256}`);
  console.log(`BTC Price/Net:    $${envelope.prices.BTC.priceUsd} (${envelope.prices.BTC.status}) / D=${envelope.networks.BTC.difficulty} (${envelope.networks.BTC.status})`);
  console.log(`LTC Price/Net:    $${envelope.prices.LTC.priceUsd} (${envelope.prices.LTC.status}) / D=${envelope.networks.LTC.difficulty} (${envelope.networks.LTC.status})`);
  console.log(`DOGE Price/Net:   $${envelope.prices.DOGE.priceUsd} (${envelope.prices.DOGE.status}) / D=${envelope.networks.DOGE.difficulty} (${envelope.networks.DOGE.status}, src=${envelope.networks.DOGE.source})`);
  console.log(`Saved to:         ${outPath}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
