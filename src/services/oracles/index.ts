/**
 * Pluggable Oracle Adapters & F03 Fail-Closed Engine (Phase 1.5 — §3 & §4)
 *
 * Implements:
 * - Clean TypeScript interfaces: IPriceOracleAdapter, INetworkStatsAdapter
 * - Timeouts & 429 Backoff: Connect max 3s, Request max 8s, Cycle max 20s; Backoff 60/120/240s (cap 900s)
 * - Future timestamp guard: source timestamp > 30s in future -> 'unconfirmed' (quarantine)
 * - Price Oracle Cross-Check (BTC, LTC, DOGE in USD): CoinGecko (60s) vs Kraken USD (120s), <= 5% tolerance
 * - BTC Network Stats Cross-Check: mempool.space vs WhatToMine (/coins/1.json), <= 0.001% tolerance
 * - LTC Network Stats Cross-Check: litecoinspace.org vs WhatToMine (/coins/4.json) <= 0.001% + BlockCypher height delta in [0, 2]
 * - State Transition Lock (BTC & LTC): Suspends live display on cold start or D/reward change until 2 consecutive rounds (180s in F03 / 300s in Budget) confirm the new state within 0.001%
 * - DOGE Network Stats (P1-PUB-01): Blockchair canonical (best_block_height/hash/time, NEVER data.blocks) + BlockCypher nBits deterministic fallback (source = 'blockcypher_bits')
 */

import { getActivePollingContract, type OraclePollingMode } from '@/config/gates';

export type OracleQualityStatus =
  | 'fresh'
  | 'fresh-observed'
  | 'stale'
  | 'hard_stale'
  | 'network_quiet'
  | 'unconfirmed'
  | 'conflict'
  | 'offline'
  | 'failed';

export type SupportedOracleCoin = 'BTC' | 'LTC' | 'DOGE';

export const ORACLE_TIMEOUT_LIMITS = {
  CONNECT_TIMEOUT_MS: 3000,
  REQUEST_TIMEOUT_MS: 8000,
  CYCLE_TIMEOUT_MS: 20000,
  FUTURE_DRIFT_MAX_SEC: 30,
  BACKOFF_STEPS_SEC: [60, 120, 240] as const,
  BACKOFF_MAX_CAP_SEC: 900,
} as const;

export interface RawPriceFeedObservation {
  provider: 'coingecko' | 'kraken' | string;
  coin: SupportedOracleCoin;
  quoteCurrency: 'USD' | string; // Must strictly be 'USD', never 'USDT'
  priceUsd: number;
  fetchedAtMs: number;
  sourceUpdatedAtMs?: number | null;
  responseSha256: string;
}

export interface QualifiedPriceSnapshot {
  coin: SupportedOracleCoin;
  priceUsd: number | null;
  status: OracleQualityStatus;
  source: string;
  fetchedAtIso: string;
  sourceUpdatedAtIso: string | null;
  ageSec: number;
  driftPct?: number;
  snapshotId: string;
  responseSha256: string;
  conflictReason?: string;
}

export interface RawBtcNetworkObservation {
  mempool?: {
    currentDifficulty: number;
    fetchedAtMs: number;
    responseSha256: string;
  };
  whatToMine?: {
    difficulty: number;
    blockReward: number;
    lastBlock: number;
    timestampMs: number;
    fetchedAtMs: number;
    lagging?: boolean;
    responseSha256: string;
  };
}

export interface RawLtcNetworkObservation {
  litecoinspace?: {
    currentDifficulty: number;
    fetchedAtMs: number;
    responseSha256: string;
  };
  whatToMine?: {
    difficulty: number;
    blockReward: number;
    lastBlock: number;
    timestampMs: number;
    fetchedAtMs: number;
    lagging?: boolean;
    responseSha256: string;
  };
  blockCypher?: {
    height: number;
    fetchedAtMs: number;
    responseSha256: string;
  };
}

export interface RawDogeNetworkObservation {
  blockchair?: {
    difficulty: number;
    bestBlockHeight: number;
    bestBlockHash: string;
    bestBlockTimeMs: number;
    cacheSinceMs?: number | null;
    fetchedAtMs: number;
    blocksCountFieldIgnored?: number; // Never used as tip height
    responseSha256: string;
  };
  blockCypherHeader?: {
    height: number;
    hash: string;
    bits: number;
    blockTimeMs: number;
    fetchedAtMs: number;
    responseSha256: string;
  };
  independentTipHeight?: number;
}

export interface QualifiedNetworkSnapshot {
  coin: SupportedOracleCoin;
  algorithm: 'SHA-256' | 'Scrypt';
  difficulty: number | null;
  blockReward: number | null;
  blockHeight: number | null;
  blockHash: string | null;
  status: OracleQualityStatus;
  source: string;
  fetchedAtIso: string;
  sourceUpdatedAtIso: string | null;
  ageSec: number;
  snapshotId: string;
  responseSha256: string;
  conflictBanner?: boolean;
  reason?: string;
}

// ============================================================================
// Pluggable Adapter Interfaces
// ============================================================================

export interface IPriceOracleAdapter {
  readonly providerName: string;
  fetchUsdPrices(coins: SupportedOracleCoin[]): Promise<Record<SupportedOracleCoin, RawPriceFeedObservation>>;
}

export interface INetworkStatsAdapter<T extends SupportedOracleCoin = SupportedOracleCoin> {
  readonly providerName: string;
  readonly coin: T;
  fetchNetworkSnapshot(nowMs?: number): Promise<QualifiedNetworkSnapshot>;
}

// ============================================================================
// Backoff & Rate-Limit Calculator (HTTP 429)
// ============================================================================

export function compute429BackoffSec(consecutive429Count: number, retryAfterHeaderSec?: number | null): number {
  if (
    typeof retryAfterHeaderSec === 'number' &&
    Number.isFinite(retryAfterHeaderSec) &&
    retryAfterHeaderSec > 0
  ) {
    return Math.min(retryAfterHeaderSec, ORACLE_TIMEOUT_LIMITS.BACKOFF_MAX_CAP_SEC);
  }
  const idx = Math.max(0, Math.min(consecutive429Count - 1, ORACLE_TIMEOUT_LIMITS.BACKOFF_STEPS_SEC.length - 1));
  const step = ORACLE_TIMEOUT_LIMITS.BACKOFF_STEPS_SEC[idx] ?? 60;
  if (consecutive429Count > ORACLE_TIMEOUT_LIMITS.BACKOFF_STEPS_SEC.length) {
    const scaled = 240 * Math.pow(2, consecutive429Count - 3);
    return Math.min(scaled, ORACLE_TIMEOUT_LIMITS.BACKOFF_MAX_CAP_SEC);
  }
  return Math.min(step, ORACLE_TIMEOUT_LIMITS.BACKOFF_MAX_CAP_SEC);
}

// ============================================================================
// Future Timestamp & Effective Age Helper
// ============================================================================

export function evaluateEffectiveAgeSec(
  nowMs: number,
  fetchedAtMs: number,
  sourceUpdatedAtMs?: number | null,
  cacheSinceMs?: number | null
): { quarantinedFuture: boolean; effectiveAgeSec: number } {
  const maxFutureMs = ORACLE_TIMEOUT_LIMITS.FUTURE_DRIFT_MAX_SEC * 1000;

  if (fetchedAtMs - nowMs > maxFutureMs) {
    return { quarantinedFuture: true, effectiveAgeSec: Infinity };
  }
  if (typeof sourceUpdatedAtMs === 'number' && sourceUpdatedAtMs - nowMs > maxFutureMs) {
    return { quarantinedFuture: true, effectiveAgeSec: Infinity };
  }
  if (typeof cacheSinceMs === 'number' && cacheSinceMs - nowMs > maxFutureMs) {
    return { quarantinedFuture: true, effectiveAgeSec: Infinity };
  }

  // Re-fetching HTTP 200 never resets an older sourceUpdatedAtMs or cacheSinceMs!
  // Oldest timestamp decides effective age.
  const candidateTimestamps = [fetchedAtMs];
  if (typeof sourceUpdatedAtMs === 'number' && Number.isFinite(sourceUpdatedAtMs)) {
    candidateTimestamps.push(sourceUpdatedAtMs);
  }
  if (typeof cacheSinceMs === 'number' && Number.isFinite(cacheSinceMs)) {
    candidateTimestamps.push(cacheSinceMs);
  }

  const oldestTimestampMs = Math.min(...candidateTimestamps);
  const effectiveAgeSec = Math.max(0, (nowMs - oldestTimestampMs) / 1000);

  return { quarantinedFuture: false, effectiveAgeSec };
}

// ============================================================================
// 1. Price Oracle Cross-Check & Failover (BTC, LTC, DOGE in USD)
// ============================================================================

export function evaluatePriceOraclePair(params: {
  coin: SupportedOracleCoin;
  primaryCg?: RawPriceFeedObservation | null;
  secondaryKraken?: RawPriceFeedObservation | null;
  lastValidCgCrossCheckMs?: number | null;
  nowMs?: number;
  mode?: OraclePollingMode;
}): QualifiedPriceSnapshot {
  const {
    coin,
    primaryCg,
    secondaryKraken,
    lastValidCgCrossCheckMs = null,
    nowMs = Date.now(),
    mode = 'F03_STANDARD',
  } = params;

  const contract = getActivePollingContract(mode);
  const freshTtlSec = contract.priceFreshTtlSec; // 180s in F03, 360s in BUDGET_300S
  const staleMaxSec = contract.priceStaleMaxSec; // 600s

  // Reject non-USD pairs (never silently treat USDT as USD) or non-positive prices
  const isCgValidPair =
    primaryCg &&
    primaryCg.quoteCurrency === 'USD' &&
    typeof primaryCg.priceUsd === 'number' &&
    Number.isFinite(primaryCg.priceUsd) &&
    primaryCg.priceUsd > 0;

  const isKrakenValidPair =
    secondaryKraken &&
    secondaryKraken.quoteCurrency === 'USD' &&
    typeof secondaryKraken.priceUsd === 'number' &&
    Number.isFinite(secondaryKraken.priceUsd) &&
    secondaryKraken.priceUsd > 0;

  // Both present -> Cross-check |P_CG - P_Kraken| / P_CG <= 0.05 (5%)
  if (isCgValidPair && isKrakenValidPair) {
    const cgAge = evaluateEffectiveAgeSec(
      nowMs,
      primaryCg.fetchedAtMs,
      primaryCg.sourceUpdatedAtMs
    );
    const krakenAge = evaluateEffectiveAgeSec(
      nowMs,
      secondaryKraken.fetchedAtMs,
      secondaryKraken.sourceUpdatedAtMs
    );

    if (cgAge.quarantinedFuture || krakenAge.quarantinedFuture) {
      return {
        coin,
        priceUsd: null,
        status: 'unconfirmed',
        source: 'coingecko+kraken',
        fetchedAtIso: new Date(primaryCg.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: null,
        ageSec: Infinity,
        snapshotId: `price-${coin.toLowerCase()}-unconfirmed-future`,
        responseSha256: primaryCg.responseSha256,
        conflictReason: 'Source timestamp is >30s in the future (quarantined).',
      };
    }

    const driftRatio = Math.abs(primaryCg.priceUsd - secondaryKraken.priceUsd) / primaryCg.priceUsd;
    const driftPct = driftRatio * 100;

    if (driftRatio > 0.05) {
      // Conflict (>5% deviation) -> DO NOT average, suspend net/ROI immediately
      return {
        coin,
        priceUsd: null,
        status: 'conflict',
        source: 'coingecko+kraken',
        fetchedAtIso: new Date(primaryCg.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: primaryCg.sourceUpdatedAtMs
          ? new Date(primaryCg.sourceUpdatedAtMs).toISOString()
          : null,
        ageSec: Math.max(cgAge.effectiveAgeSec, krakenAge.effectiveAgeSec),
        driftPct,
        snapshotId: `price-${coin.toLowerCase()}-conflict`,
        responseSha256: primaryCg.responseSha256,
        conflictReason: `Price drift ${(driftRatio * 100).toFixed(2)}% exceeds 5% threshold between CoinGecko ($${primaryCg.priceUsd}) and Kraken ($${secondaryKraken.priceUsd}).`,
      };
    }

    const combinedAgeSec = Math.max(cgAge.effectiveAgeSec, krakenAge.effectiveAgeSec);
    let status: OracleQualityStatus = 'fresh-observed';
    if (combinedAgeSec > staleMaxSec) {
      status = 'hard_stale';
    } else if (combinedAgeSec > freshTtlSec) {
      status = 'stale';
    } else if (primaryCg.sourceUpdatedAtMs) {
      status = 'fresh';
    }

    const isUsable = status === 'fresh' || status === 'fresh-observed';

    return {
      coin,
      priceUsd: isUsable ? primaryCg.priceUsd : null,
      status,
      source: 'coingecko+kraken_verified',
      fetchedAtIso: new Date(primaryCg.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: primaryCg.sourceUpdatedAtMs
        ? new Date(primaryCg.sourceUpdatedAtMs).toISOString()
        : null,
      ageSec: combinedAgeSec,
      driftPct,
      snapshotId: `price-${coin.toLowerCase()}-${primaryCg.fetchedAtMs}`,
      responseSha256: primaryCg.responseSha256,
    };
  }

  // CoinGecko outage -> Kraken failover allowed ONLY up to 180s from lastValidCgCrossCheckMs
  if (!isCgValidPair && isKrakenValidPair) {
    const krakenAge = evaluateEffectiveAgeSec(
      nowMs,
      secondaryKraken.fetchedAtMs,
      secondaryKraken.sourceUpdatedAtMs
    );
    const timeSinceLastCgCheckSec =
      typeof lastValidCgCrossCheckMs === 'number'
        ? (nowMs - lastValidCgCrossCheckMs) / 1000
        : Infinity;

    if (
      !krakenAge.quarantinedFuture &&
      krakenAge.effectiveAgeSec <= freshTtlSec &&
      timeSinceLastCgCheckSec >= 0 &&
      timeSinceLastCgCheckSec <= 180
    ) {
      return {
        coin,
        priceUsd: secondaryKraken.priceUsd,
        status: 'fresh-observed',
        source: 'kraken_failover',
        fetchedAtIso: new Date(secondaryKraken.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: null,
        ageSec: krakenAge.effectiveAgeSec,
        snapshotId: `price-${coin.toLowerCase()}-kraken-failover-${secondaryKraken.fetchedAtMs}`,
        responseSha256: secondaryKraken.responseSha256,
      };
    }

    return {
      coin,
      priceUsd: null,
      status: 'unconfirmed',
      source: 'kraken_unconfirmed',
      fetchedAtIso: new Date(secondaryKraken.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: null,
      ageSec: krakenAge.effectiveAgeSec,
      snapshotId: `price-${coin.toLowerCase()}-unconfirmed`,
      responseSha256: secondaryKraken.responseSha256,
      conflictReason:
        'Kraken failover exceeded 180s window since last valid CoinGecko cross-check.',
    };
  }

  return {
    coin,
    priceUsd: null,
    status: 'unconfirmed',
    source: 'none',
    fetchedAtIso: new Date(nowMs).toISOString(),
    sourceUpdatedAtIso: null,
    ageSec: Infinity,
    snapshotId: `price-${coin.toLowerCase()}-missing`,
    responseSha256: '',
    conflictReason: 'Missing or unverified secondary price confirmation.',
  };
}

// ============================================================================
// 2. State Transition Lock for BTC & LTC (2-Round Confirmation Guard)
// ============================================================================

export interface AcceptedNetworkState {
  difficulty: number;
  blockReward: number;
  lastWtmBlockHeight: number;
  lastWtmTimestampMs: number;
  confirmedAtMs: number;
}

export interface PendingStateCandidate {
  difficulty: number;
  blockReward: number;
  confirmations: number;
  lastConfirmedRoundAtMs: number;
}

export class BtcLtcStateTransitionGuard {
  private acceptedState: AcceptedNetworkState | null = null;
  private pendingCandidate: PendingStateCandidate | null = null;
  private readonly mode: OraclePollingMode;

  constructor(mode: OraclePollingMode = 'F03_STANDARD', initialAccepted?: AcceptedNetworkState) {
    this.mode = mode;
    if (initialAccepted) {
      this.acceptedState = { ...initialAccepted };
    }
  }

  public getAcceptedState(): AcceptedNetworkState | null {
    return this.acceptedState;
  }

  private isSameState(
    d1: number,
    r1: number,
    d2: number,
    r2: number
  ): boolean {
    const diffPct = (100 * Math.abs(d1 - d2)) / d1;
    const rewardSame = Math.abs(r1 - r2) <= 1e-9;
    return diffPct <= 0.001 && rewardSame;
  }

  /**
   * Evaluates whether a newly cross-checked (difficulty, blockReward) state can be released as live,
   * or must remain suspended ('unconfirmed') until 2 consecutive regular rounds confirm it.
   */
  public recordVerifiedRound(params: {
    difficulty: number;
    blockReward: number;
    wtmBlockHeight: number;
    wtmTimestampMs: number;
    roundTimestampMs: number;
  }): { allowedLive: boolean; confirmations: number; requiredRounds: number; reason?: string } {
    const contract = getActivePollingContract(this.mode);
    const requiredRounds = contract.confirmationRoundsRequired; // 2
    const minRoundSpacingMs = contract.confirmationRoundIntervalSec * 1000; // 180s or 300s

    const { difficulty, blockReward, wtmBlockHeight, wtmTimestampMs, roundTimestampMs } = params;

    // Check if WTM height or timestamp regressed vs accepted state
    if (this.acceptedState) {
      if (
        wtmBlockHeight < this.acceptedState.lastWtmBlockHeight ||
        wtmTimestampMs < this.acceptedState.lastWtmTimestampMs
      ) {
        return {
          allowedLive: false,
          confirmations: 0,
          requiredRounds,
          reason: 'WTM block height or source timestamp regressed relative to last accepted snapshot.',
        };
      }

      // If unchanged relative to acceptedState (within 0.001% D and identical reward)
      if (
        this.isSameState(
          this.acceptedState.difficulty,
          this.acceptedState.blockReward,
          difficulty,
          blockReward
        )
      ) {
        this.pendingCandidate = null;
        this.acceptedState = {
          difficulty,
          blockReward,
          lastWtmBlockHeight: wtmBlockHeight,
          lastWtmTimestampMs: wtmTimestampMs,
          confirmedAtMs: roundTimestampMs,
        };
        return {
          allowedLive: true,
          confirmations: requiredRounds,
          requiredRounds,
        };
      }
    }

    // Cold start OR state transition detected!
    if (
      !this.pendingCandidate ||
      !this.isSameState(
        this.pendingCandidate.difficulty,
        this.pendingCandidate.blockReward,
        difficulty,
        blockReward
      )
    ) {
      this.pendingCandidate = {
        difficulty,
        blockReward,
        confirmations: 1,
        lastConfirmedRoundAtMs: roundTimestampMs,
      };
      return {
        allowedLive: false,
        confirmations: 1,
        requiredRounds,
        reason: `State transition lock active (1/${requiredRounds} confirmation rounds completed).`,
      };
    }

    // Second (or subsequent) round for the same candidate state:
    // Verify it arrived in a subsequent regular round (>= round interval)
    const elapsedMs = roundTimestampMs - this.pendingCandidate.lastConfirmedRoundAtMs;
    if (elapsedMs >= minRoundSpacingMs) {
      this.pendingCandidate.confirmations += 1;
      this.pendingCandidate.lastConfirmedRoundAtMs = roundTimestampMs;
    }

    if (this.pendingCandidate.confirmations >= requiredRounds) {
      this.acceptedState = {
        difficulty,
        blockReward,
        lastWtmBlockHeight: wtmBlockHeight,
        lastWtmTimestampMs: wtmTimestampMs,
        confirmedAtMs: roundTimestampMs,
      };
      this.pendingCandidate = null;
      return {
        allowedLive: true,
        confirmations: requiredRounds,
        requiredRounds,
      };
    }

    return {
      allowedLive: false,
      confirmations: this.pendingCandidate.confirmations,
      requiredRounds,
      reason: `State transition lock active (${this.pendingCandidate.confirmations}/${requiredRounds} confirmation rounds completed).`,
    };
  }
}

// ============================================================================
// 3. BTC Network Stats Cross-Check (mempool.space vs WhatToMine /coins/1.json)
// ============================================================================

export function evaluateBtcNetworkStats(params: {
  observation: RawBtcNetworkObservation;
  nowMs?: number;
  mode?: OraclePollingMode;
  transitionGuard?: BtcLtcStateTransitionGuard;
}): QualifiedNetworkSnapshot {
  const { observation, nowMs = Date.now(), mode = 'F03_STANDARD', transitionGuard } = params;
  const { mempool, whatToMine } = observation;
  const contract = getActivePollingContract(mode);

  if (!mempool || !whatToMine) {
    return {
      coin: 'BTC',
      algorithm: 'SHA-256',
      difficulty: null,
      blockReward: null,
      blockHeight: null,
      blockHash: null,
      status: 'unconfirmed',
      source: 'mempool.space+whattomine',
      fetchedAtIso: new Date(nowMs).toISOString(),
      sourceUpdatedAtIso: null,
      ageSec: Infinity,
      snapshotId: `btc-net-missing-${nowMs}`,
      responseSha256: mempool?.responseSha256 ?? whatToMine?.responseSha256 ?? '',
      reason: 'Missing primary mempool.space or WhatToMine BTC observation.',
    };
  }

  // Both observations must be captured within the same max 20s cycle window
  const cycleSkewMs = Math.abs(mempool.fetchedAtMs - whatToMine.fetchedAtMs);
  if (cycleSkewMs > ORACLE_TIMEOUT_LIMITS.CYCLE_TIMEOUT_MS) {
    return {
      coin: 'BTC',
      algorithm: 'SHA-256',
      difficulty: null,
      blockReward: null,
      blockHeight: whatToMine.lastBlock,
      blockHash: null,
      status: 'unconfirmed',
      source: 'mempool.space+whattomine',
      fetchedAtIso: new Date(mempool.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
      ageSec: Infinity,
      snapshotId: `btc-net-skew-${nowMs}`,
      responseSha256: mempool.responseSha256,
      reason: `Feed cycle skew (${cycleSkewMs}ms) exceeds 20s limit.`,
    };
  }

  const ageCheck = evaluateEffectiveAgeSec(
    nowMs,
    Math.min(mempool.fetchedAtMs, whatToMine.fetchedAtMs),
    whatToMine.timestampMs
  );

  if (ageCheck.quarantinedFuture) {
    return {
      coin: 'BTC',
      algorithm: 'SHA-256',
      difficulty: null,
      blockReward: null,
      blockHeight: whatToMine.lastBlock,
      blockHash: null,
      status: 'unconfirmed',
      source: 'mempool.space+whattomine',
      fetchedAtIso: new Date(mempool.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
      ageSec: Infinity,
      snapshotId: `btc-net-future-${nowMs}`,
      responseSha256: mempool.responseSha256,
      reason: 'Source timestamp is >30s in the future (quarantined).',
    };
  }

  if (
    mempool.currentDifficulty <= 0 ||
    whatToMine.difficulty <= 0 ||
    whatToMine.blockReward < 0 ||
    whatToMine.lastBlock <= 0
  ) {
    return {
      coin: 'BTC',
      algorithm: 'SHA-256',
      difficulty: null,
      blockReward: null,
      blockHeight: null,
      blockHash: null,
      status: 'failed',
      source: 'mempool.space+whattomine',
      fetchedAtIso: new Date(mempool.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: null,
      ageSec: ageCheck.effectiveAgeSec,
      snapshotId: `btc-net-invalid-${nowMs}`,
      responseSha256: mempool.responseSha256,
      reason: 'Invalid non-positive difficulty, block height, or negative reward.',
    };
  }

  // Numerical tolerance: 100 * |D_mempool - D_WTM| / D_mempool <= 0.001%
  const diffPct =
    (100 * Math.abs(mempool.currentDifficulty - whatToMine.difficulty)) /
    mempool.currentDifficulty;

  if (diffPct > 0.001) {
    return {
      coin: 'BTC',
      algorithm: 'SHA-256',
      difficulty: null,
      blockReward: null,
      blockHeight: whatToMine.lastBlock,
      blockHash: null,
      status: 'conflict',
      source: 'mempool.space+whattomine',
      fetchedAtIso: new Date(mempool.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
      ageSec: ageCheck.effectiveAgeSec,
      snapshotId: `btc-net-conflict-${nowMs}`,
      responseSha256: mempool.responseSha256,
      conflictBanner: true,
      reason: `BTC difficulty drift ${diffPct.toFixed(6)}% exceeds 0.001% tolerance.`,
    };
  }

  // Check 2-round state transition lock if provided
  if (transitionGuard) {
    const guardRes = transitionGuard.recordVerifiedRound({
      difficulty: mempool.currentDifficulty,
      blockReward: whatToMine.blockReward,
      wtmBlockHeight: whatToMine.lastBlock,
      wtmTimestampMs: whatToMine.timestampMs,
      roundTimestampMs: nowMs,
    });
    if (!guardRes.allowedLive) {
      return {
        coin: 'BTC',
        algorithm: 'SHA-256',
        difficulty: null,
        blockReward: null,
        blockHeight: whatToMine.lastBlock,
        blockHash: null,
        status: 'unconfirmed',
        source: 'mempool.space+whattomine',
        fetchedAtIso: new Date(mempool.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
        ageSec: ageCheck.effectiveAgeSec,
        snapshotId: `btc-net-transition-lock-${nowMs}`,
        responseSha256: mempool.responseSha256,
        reason: guardRes.reason,
      };
    }
  }

  let status: OracleQualityStatus = 'fresh';
  if (ageCheck.effectiveAgeSec > contract.networkStaleMaxSec) {
    status = 'hard_stale';
  } else if (ageCheck.effectiveAgeSec > contract.networkFreshTtlSec) {
    status = 'stale';
  }

  const isLive = status === 'fresh';

  return {
    coin: 'BTC',
    algorithm: 'SHA-256',
    difficulty: isLive ? mempool.currentDifficulty : null,
    blockReward: isLive ? whatToMine.blockReward : null,
    blockHeight: whatToMine.lastBlock,
    blockHash: null,
    status,
    source: 'mempool.space+whattomine',
    fetchedAtIso: new Date(mempool.fetchedAtMs).toISOString(),
    sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
    ageSec: ageCheck.effectiveAgeSec,
    snapshotId: `btc-net-${whatToMine.lastBlock}-${mempool.fetchedAtMs}`,
    responseSha256: mempool.responseSha256,
  };
}

// ============================================================================
// 4. LTC Network Stats Cross-Check (litecoinspace + WTM + BlockCypher height)
// ============================================================================

export function evaluateLtcNetworkStats(params: {
  observation: RawLtcNetworkObservation;
  nowMs?: number;
  mode?: OraclePollingMode;
  transitionGuard?: BtcLtcStateTransitionGuard;
}): QualifiedNetworkSnapshot {
  const { observation, nowMs = Date.now(), mode = 'F03_STANDARD', transitionGuard } = params;
  const { litecoinspace, whatToMine, blockCypher } = observation;
  const contract = getActivePollingContract(mode);

  if (!litecoinspace || !whatToMine || !blockCypher) {
    return {
      coin: 'LTC',
      algorithm: 'Scrypt',
      difficulty: null,
      blockReward: null,
      blockHeight: null,
      blockHash: null,
      status: 'unconfirmed',
      source: 'litecoinspace+whattomine+blockcypher',
      fetchedAtIso: new Date(nowMs).toISOString(),
      sourceUpdatedAtIso: null,
      ageSec: Infinity,
      snapshotId: `ltc-net-missing-${nowMs}`,
      responseSha256: litecoinspace?.responseSha256 ?? '',
      reason: 'Missing litecoinspace, WhatToMine, or BlockCypher LTC observation.',
    };
  }

  // BlockCypher LTC height plausibility check: 0 <= height_BlockCypher - last_block_WTM <= 2
  const heightDelta = blockCypher.height - whatToMine.lastBlock;
  if (heightDelta < 0 || heightDelta > 2) {
    return {
      coin: 'LTC',
      algorithm: 'Scrypt',
      difficulty: null,
      blockReward: null,
      blockHeight: blockCypher.height,
      blockHash: null,
      status: 'unconfirmed',
      source: 'litecoinspace+whattomine+blockcypher',
      fetchedAtIso: new Date(litecoinspace.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
      ageSec: 0,
      snapshotId: `ltc-net-height-delta-${nowMs}`,
      responseSha256: litecoinspace.responseSha256,
      reason: `LTC BlockCypher height delta (${heightDelta}) outside allowed [0, 2] window (fail-closed).`,
    };
  }

  // Numerical tolerance: 100 * |D_litecoinspace - D_WTM| / D_litecoinspace <= 0.001%
  const diffPct =
    (100 * Math.abs(litecoinspace.currentDifficulty - whatToMine.difficulty)) /
    litecoinspace.currentDifficulty;

  if (diffPct > 0.001) {
    return {
      coin: 'LTC',
      algorithm: 'Scrypt',
      difficulty: null,
      blockReward: null,
      blockHeight: blockCypher.height,
      blockHash: null,
      status: 'conflict',
      source: 'litecoinspace+whattomine+blockcypher',
      fetchedAtIso: new Date(litecoinspace.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
      ageSec: 0,
      snapshotId: `ltc-net-conflict-${nowMs}`,
      responseSha256: litecoinspace.responseSha256,
      conflictBanner: true,
      reason: `LTC difficulty drift ${diffPct.toFixed(6)}% exceeds 0.001% tolerance.`,
    };
  }

  const ageCheck = evaluateEffectiveAgeSec(
    nowMs,
    Math.min(litecoinspace.fetchedAtMs, whatToMine.fetchedAtMs, blockCypher.fetchedAtMs),
    whatToMine.timestampMs
  );

  if (ageCheck.quarantinedFuture) {
    return {
      coin: 'LTC',
      algorithm: 'Scrypt',
      difficulty: null,
      blockReward: null,
      blockHeight: blockCypher.height,
      blockHash: null,
      status: 'unconfirmed',
      source: 'litecoinspace+whattomine+blockcypher',
      fetchedAtIso: new Date(litecoinspace.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
      ageSec: Infinity,
      snapshotId: `ltc-net-future-${nowMs}`,
      responseSha256: litecoinspace.responseSha256,
      reason: 'Source timestamp is >30s in the future (quarantined).',
    };
  }

  if (transitionGuard) {
    const guardRes = transitionGuard.recordVerifiedRound({
      difficulty: litecoinspace.currentDifficulty,
      blockReward: whatToMine.blockReward,
      wtmBlockHeight: whatToMine.lastBlock,
      wtmTimestampMs: whatToMine.timestampMs,
      roundTimestampMs: nowMs,
    });
    if (!guardRes.allowedLive) {
      return {
        coin: 'LTC',
        algorithm: 'Scrypt',
        difficulty: null,
        blockReward: null,
        blockHeight: blockCypher.height,
        blockHash: null,
        status: 'unconfirmed',
        source: 'litecoinspace+whattomine+blockcypher',
        fetchedAtIso: new Date(litecoinspace.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
        ageSec: ageCheck.effectiveAgeSec,
        snapshotId: `ltc-net-transition-lock-${nowMs}`,
        responseSha256: litecoinspace.responseSha256,
        reason: guardRes.reason,
      };
    }
  }

  let status: OracleQualityStatus = 'fresh';
  if (ageCheck.effectiveAgeSec > contract.networkStaleMaxSec) {
    status = 'hard_stale';
  } else if (ageCheck.effectiveAgeSec > contract.networkFreshTtlSec) {
    status = 'stale';
  }

  const isLive = status === 'fresh';

  return {
    coin: 'LTC',
    algorithm: 'Scrypt',
    difficulty: isLive ? litecoinspace.currentDifficulty : null,
    blockReward: isLive ? whatToMine.blockReward : null,
    blockHeight: blockCypher.height,
    blockHash: null,
    status,
    source: 'litecoinspace+whattomine+blockcypher',
    fetchedAtIso: new Date(litecoinspace.fetchedAtMs).toISOString(),
    sourceUpdatedAtIso: new Date(whatToMine.timestampMs).toISOString(),
    ageSec: ageCheck.effectiveAgeSec,
    snapshotId: `ltc-net-${blockCypher.height}-${litecoinspace.fetchedAtMs}`,
    responseSha256: litecoinspace.responseSha256,
  };
}

// ============================================================================
// 5. DOGE Network Stats (P1-PUB-01 Policy & Deterministic nBits Calculation)
// ============================================================================

/**
 * Deterministically computes difficulty D from compact target `bits` (nBits):
 * target = (bits & 0x7fffff) * 256^((bits >> 24) - 3)
 * D = (0xffff * 256^(0x1d - 3)) / target = (0xffff / mantissa) * 256^(0x1d - exponent)
 *
 * Verified against P1-PUB-01 Dossier:
 * - bits = 436249160 (block 6445348) -> D = 26465791.704217214
 * - bits = 427209881 (block 6445352) -> D = 36181164.494567186
 */
export function calculateDifficultyFromBits(bits: number): number {
  if (!Number.isInteger(bits) || bits <= 0) {
    throw new Error(`Invalid compact nBits integer: ${bits}`);
  }
  const exponent = (bits >>> 24) & 0xff;
  const mantissa = bits & 0x7fffff;
  if (mantissa === 0) {
    throw new Error(`Invalid zero mantissa in nBits: ${bits}`);
  }
  return (0xffff / mantissa) * Math.pow(256, 0x1d - exponent);
}

export const DOGE_BLOCK_SUBSIDY = 10000;

export function evaluateDogeNetworkStats(params: {
  observation: RawDogeNetworkObservation;
  nowMs?: number;
  mode?: OraclePollingMode;
}): QualifiedNetworkSnapshot {
  const { observation, nowMs = Date.now(), mode = 'F03_STANDARD' } = params;
  const { blockchair, blockCypherHeader, independentTipHeight } = observation;
  const contract = getActivePollingContract(mode);
  const freshTtlSec = contract.dogeFreshTtlSec; // 240s in F03, 360s in BUDGET_300S
  const staleMaxSec = contract.dogeStaleMaxSec; // 600s

  // Case 1: Both Blockchair canonical and BlockCypher header present -> cross-verify
  if (blockchair && blockCypherHeader) {
    const derivedDiff = calculateDifficultyFromBits(blockCypherHeader.bits);

    // Same height but different block hash -> conflict!
    if (
      blockchair.bestBlockHeight === blockCypherHeader.height &&
      blockchair.bestBlockHash !== blockCypherHeader.hash
    ) {
      return {
        coin: 'DOGE',
        algorithm: 'Scrypt',
        difficulty: null,
        blockReward: null,
        blockHeight: blockchair.bestBlockHeight,
        blockHash: blockchair.bestBlockHash,
        status: 'conflict',
        source: 'blockchair+blockcypher_bits',
        fetchedAtIso: new Date(blockchair.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: new Date(blockchair.bestBlockTimeMs).toISOString(),
        ageSec: 0,
        snapshotId: `doge-hash-conflict-${nowMs}`,
        responseSha256: blockchair.responseSha256,
        conflictBanner: true,
        reason: 'Block hash mismatch at identical block height between Blockchair and BlockCypher.',
      };
    }

    // Same block hash -> nBits derived difficulty must match within <= 0.001%
    if (blockchair.bestBlockHash === blockCypherHeader.hash) {
      const relDiffPct = (100 * Math.abs(blockchair.difficulty - derivedDiff)) / derivedDiff;
      if (relDiffPct > 0.001) {
        return {
          coin: 'DOGE',
          algorithm: 'Scrypt',
          difficulty: null,
          blockReward: null,
          blockHeight: blockchair.bestBlockHeight,
          blockHash: blockchair.bestBlockHash,
          status: 'conflict',
          source: 'blockchair+blockcypher_bits',
          fetchedAtIso: new Date(blockchair.fetchedAtMs).toISOString(),
          sourceUpdatedAtIso: new Date(blockchair.bestBlockTimeMs).toISOString(),
          ageSec: 0,
          snapshotId: `doge-nbits-mismatch-${nowMs}`,
          responseSha256: blockchair.responseSha256,
          conflictBanner: true,
          reason: `DOGE difficulty at identical block hash differs by ${relDiffPct.toFixed(6)}% (> 0.001%).`,
        };
      }
    } else {
      // Different heights: if D-gap > 5%, trigger conflict banner until resolved
      const gapPct = (100 * Math.abs(blockchair.difficulty - derivedDiff)) / derivedDiff;
      if (gapPct > 5) {
        return {
          coin: 'DOGE',
          algorithm: 'Scrypt',
          difficulty: null,
          blockReward: null,
          blockHeight: blockchair.bestBlockHeight,
          blockHash: blockchair.bestBlockHash,
          status: 'conflict',
          source: 'blockchair+blockcypher_bits',
          fetchedAtIso: new Date(blockchair.fetchedAtMs).toISOString(),
          sourceUpdatedAtIso: new Date(blockchair.bestBlockTimeMs).toISOString(),
          ageSec: 0,
          snapshotId: `doge-dgap-conflict-${nowMs}`,
          responseSha256: blockchair.responseSha256,
          conflictBanner: true,
          reason: `DOGE difficulty gap ${gapPct.toFixed(2)}% (> 5%) across different tips requires recheck.`,
        };
      }
    }

    const ageCheck = evaluateEffectiveAgeSec(
      nowMs,
      blockchair.fetchedAtMs,
      null,
      blockchair.cacheSinceMs ?? blockchair.fetchedAtMs
    );

    if (ageCheck.quarantinedFuture) {
      return {
        coin: 'DOGE',
        algorithm: 'Scrypt',
        difficulty: null,
        blockReward: null,
        blockHeight: blockchair.bestBlockHeight,
        blockHash: blockchair.bestBlockHash,
        status: 'unconfirmed',
        source: 'blockchair',
        fetchedAtIso: new Date(blockchair.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: null,
        ageSec: Infinity,
        snapshotId: `doge-future-${nowMs}`,
        responseSha256: blockchair.responseSha256,
        reason: 'Source timestamp >30s in the future.',
      };
    }

    const observedTip = Math.max(
      blockchair.bestBlockHeight,
      blockCypherHeader.height,
      independentTipHeight ?? 0
    );
    const blocksBehind = Math.max(0, observedTip - blockchair.bestBlockHeight);
    const blockAgeSec = Math.max(0, (nowMs - blockchair.bestBlockTimeMs) / 1000);

    let status: OracleQualityStatus = 'fresh';
    if (ageCheck.effectiveAgeSec > staleMaxSec || blocksBehind > 5) {
      status = 'hard_stale';
    } else if (
      ageCheck.effectiveAgeSec > freshTtlSec ||
      (blocksBehind >= 3 && blocksBehind <= 5)
    ) {
      status = 'stale';
    } else if (
      blockAgeSec > 300 &&
      blockchair.bestBlockHeight === blockCypherHeader.height &&
      blockchair.bestBlockHash === blockCypherHeader.hash
    ) {
      status = 'network_quiet';
    }

    const isUsable = status === 'fresh' || status === 'network_quiet';

    return {
      coin: 'DOGE',
      algorithm: 'Scrypt',
      difficulty: isUsable ? blockchair.difficulty : null,
      blockReward: isUsable ? DOGE_BLOCK_SUBSIDY : null,
      blockHeight: blockchair.bestBlockHeight,
      blockHash: blockchair.bestBlockHash,
      status,
      source: 'blockchair',
      fetchedAtIso: new Date(blockchair.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(blockchair.bestBlockTimeMs).toISOString(),
      ageSec: ageCheck.effectiveAgeSec,
      snapshotId: `doge-bc-${blockchair.bestBlockHeight}-${blockchair.fetchedAtMs}`,
      responseSha256: blockchair.responseSha256,
    };
  }

  // Case 2: Blockchair unavailable -> Qualified Fallback to BlockCypher header nBits
  if (!blockchair && blockCypherHeader) {
    const derivedDiff = calculateDifficultyFromBits(blockCypherHeader.bits);
    const ageCheck = evaluateEffectiveAgeSec(nowMs, blockCypherHeader.fetchedAtMs);

    if (ageCheck.quarantinedFuture) {
      return {
        coin: 'DOGE',
        algorithm: 'Scrypt',
        difficulty: null,
        blockReward: null,
        blockHeight: blockCypherHeader.height,
        blockHash: blockCypherHeader.hash,
        status: 'unconfirmed',
        source: 'blockcypher_bits',
        fetchedAtIso: new Date(blockCypherHeader.fetchedAtMs).toISOString(),
        sourceUpdatedAtIso: null,
        ageSec: Infinity,
        snapshotId: `doge-bcy-future-${nowMs}`,
        responseSha256: blockCypherHeader.responseSha256,
      };
    }

    const observedTip = Math.max(blockCypherHeader.height, independentTipHeight ?? 0);
    const blocksBehind = Math.max(0, observedTip - blockCypherHeader.height);

    let status: OracleQualityStatus = 'fresh';
    if (ageCheck.effectiveAgeSec > staleMaxSec || blocksBehind > 5) {
      status = 'hard_stale';
    } else if (
      ageCheck.effectiveAgeSec > freshTtlSec ||
      (blocksBehind >= 3 && blocksBehind <= 5)
    ) {
      status = 'stale';
    }

    const isUsable = status === 'fresh';

    return {
      coin: 'DOGE',
      algorithm: 'Scrypt',
      difficulty: isUsable ? derivedDiff : null,
      blockReward: isUsable ? DOGE_BLOCK_SUBSIDY : null,
      blockHeight: blockCypherHeader.height,
      blockHash: blockCypherHeader.hash,
      status,
      source: 'blockcypher_bits',
      fetchedAtIso: new Date(blockCypherHeader.fetchedAtMs).toISOString(),
      sourceUpdatedAtIso: new Date(blockCypherHeader.blockTimeMs).toISOString(),
      ageSec: ageCheck.effectiveAgeSec,
      snapshotId: `doge-bcy-${blockCypherHeader.height}-${blockCypherHeader.fetchedAtMs}`,
      responseSha256: blockCypherHeader.responseSha256,
    };
  }

  return {
    coin: 'DOGE',
    algorithm: 'Scrypt',
    difficulty: null,
    blockReward: null,
    blockHeight: null,
    blockHash: null,
    status: 'unconfirmed',
    source: 'none',
    fetchedAtIso: new Date(nowMs).toISOString(),
    sourceUpdatedAtIso: null,
    ageSec: Infinity,
    snapshotId: `doge-missing-${nowMs}`,
    responseSha256: '',
    reason: 'No qualified DOGE network source available.',
  };
}
