import React, { useState, useEffect } from 'react';
import type { OracleQualityStatus } from '@/services/oracles';
import { formatAsiaNicosiaTimestamp } from '@/services/scrapers';
import {
  ORACLE_STALE_AFTER_MS,
  ORACLE_EXPIRED_AFTER_MS,
} from '@/core/profitability';

export interface ProvenanceFooterProps {
  source: string;
  fetchedAtIso: string | null;
  sourceUpdatedAtIso?: string | null;
  blockHeight?: number | null;
  blockHash?: string | null;
  snapshotId: string | null;
  initialStatus: OracleQualityStatus;
  freshTtlSec?: number;
  staleMaxSec?: number;
  lang?: 'de' | 'en';
}

const ProvenanceFooter: React.FC<ProvenanceFooterProps> = ({
  source,
  fetchedAtIso,
  sourceUpdatedAtIso = null,
  blockHeight = null,
  blockHash = null,
  snapshotId,
  initialStatus,
  freshTtlSec = ORACLE_STALE_AFTER_MS / 1000,
  staleMaxSec = ORACLE_EXPIRED_AFTER_MS / 1000,
  lang = 'de',
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Local 30s browser re-evaluation without any external client API calls
  useEffect(() => {
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  const fetchedMs = fetchedAtIso ? Date.parse(fetchedAtIso) : NaN;
  const sourceMs = sourceUpdatedAtIso ? Date.parse(sourceUpdatedAtIso) : NaN;
  const hasTimestamp = Number.isFinite(fetchedMs);
  const oldestMs =
    hasTimestamp && Number.isFinite(sourceMs) ? Math.min(fetchedMs, sourceMs) : fetchedMs;
  const ageSec = hasTimestamp ? Math.max(0, Math.round((nowMs - oldestMs) / 1000)) : null;

  let effectiveStatus: OracleQualityStatus = initialStatus;
  if (!hasTimestamp) {
    effectiveStatus = 'offline';
  } else if (ageSec !== null) {
    if (ageSec > staleMaxSec) {
      effectiveStatus = 'hard_stale';
    } else if (ageSec > freshTtlSec) {
      effectiveStatus = 'stale';
    }
  }

  const fetchedDisplay = hasTimestamp
    ? formatAsiaNicosiaTimestamp(new Date(fetchedMs))
    : lang === 'de'
    ? 'Daten nicht verfügbar'
    : 'Data unavailable';

  const sourceTimeDisplay =
    sourceUpdatedAtIso && Number.isFinite(sourceMs)
      ? formatAsiaNicosiaTimestamp(new Date(sourceMs))
      : lang === 'de'
      ? 'unbekannt'
      : 'unknown';

  const freshnessBadgeText =
    effectiveStatus === 'offline' || effectiveStatus === 'failed' || effectiveStatus === 'hard_stale'
      ? lang === 'de'
        ? 'Daten nicht verfügbar'
        : 'Data unavailable'
      : effectiveStatus === 'stale'
      ? lang === 'de'
        ? 'Daten veraltet'
        : 'Data stale'
      : lang === 'de'
      ? 'Live-Snapshot'
      : 'Live snapshot';

  const statusColor: Record<OracleQualityStatus, string> = {
    fresh: 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40',
    'fresh-observed': 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40',
    network_quiet: 'bg-sky-500/15 text-sky-300 border border-sky-500/40',
    stale: 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
    hard_stale: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
    unconfirmed: 'bg-amber-500/15 text-amber-300 border border-amber-500/40',
    conflict: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
    offline: 'bg-slate-800 text-slate-300 border border-slate-700',
    failed: 'bg-rose-500/15 text-rose-300 border border-rose-500/40',
  };

  return (
    <aside
      aria-label={lang === 'de' ? 'Daten-Provenienz' : 'Data Provenance'}
      className="mt-4 rounded-xl border border-slate-800/90 bg-[#0B0F17] p-3.5 text-xs text-slate-400 font-mono tabular-nums space-y-1.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-200">
            {lang === 'de' ? 'Quelle:' : 'Source:'} {source}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-mono ${
              statusColor[effectiveStatus] ?? 'bg-slate-800 text-slate-300 border border-slate-700'
            }`}
          >
            {freshnessBadgeText}
          </span>
        </div>
        <span className="text-slate-300">
          {lang === 'de' ? 'Alter:' : 'Age:'} {ageSec !== null ? `${Math.floor(ageSec / 60)}m ${ageSec % 60}s` : '—'}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
        <span>
          {lang === 'de' ? 'Abrufzeit:' : 'Fetched:'} {fetchedDisplay}
        </span>
        <span>
          {lang === 'de' ? 'Quellenzeit:' : 'Source time:'} {sourceTimeDisplay}
        </span>
        {typeof blockHeight === 'number' && (
          <span className="text-emerald-400">
            {lang === 'de' ? 'Blockhöhe:' : 'Block height:'} #{blockHeight}
          </span>
        )}
        {blockHash && (
          <span className="truncate max-w-[180px]" title={blockHash}>
            Hash: {blockHash.slice(0, 14)}…
          </span>
        )}
        <span>Snapshot: {snapshotId ?? '—'}</span>
        <span>
          {lang === 'de' ? 'Marktpreise via ' : 'Price data powered by '}
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="text-emerald-400 underline hover:text-emerald-300"
          >
            CoinGecko
          </a>
        </span>
      </div>
    </aside>
  );
};

export default ProvenanceFooter;
