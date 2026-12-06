import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  TrendingUp,
  ShieldCheck,
  Layers,
  Server,
  Home,
  ArrowUpRight,
  Cpu,
} from 'lucide-react';
import type { Miner, CoolingType, Currency } from '@/types';
import { formatCurrency, ROI_STATIONARY_LABEL } from '@/utils';
import {
  calculateProfitability,
  evaluateSnapshotFreshness,
  toBaseHashrate,
  DEFAULT_ELECTRICITY_COST_USD,
  DEFAULT_POOL_FEE_PCT,
  type LiveOracleSnapshot,
} from '@/core/profitability';
import { HOSTING_PROVIDERS } from '@/data/hosting-providers';
import {
  GLOBAL_PARAMS_EVENT,
  readStoredGlobalParams,
  type GlobalParamsPayload,
} from './GlobalParamBar';
import ProfitAlertModal from './ProfitAlertModal';

export interface InvestmentOptimizerProps {
  lang?: 'de' | 'en';
  catalogMiners: Miner[];
  oracleSnapshot?: LiveOracleSnapshot | null;
  initialElectricityCost?: number;
  initialCurrency?: Currency;
}

type CoinFocusMode = 'auto' | 'BTC' | 'LTC_DOGE';

interface EvaluatedCandidate {
  miner: Miner;
  unitPriceUsd: number | null;
  unitsCount: number;
  peripheryCapexUsd: number;
  totalCapexUsd: number | null;
  dailyRevenueUsd: number;
  dailyPowerCostUsd: number;
  dailyNetProfitUsd: number;
  monthlyNetProfitUsd: number;
  roiDays: number | null;
  breakEvenElecUsd: number;
  efficiencyJPerUnit: number;
}

function getMinerDetailHref(miner: Miner, lang: 'de' | 'en'): string {
  const prefix = lang === 'de' ? '/de' : '';
  const brandSlug =
    miner.brand_slug ||
    miner.manufacturer.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ||
    'bitmain';
  const modelSlug = miner.model_slug || miner.id;
  return `${prefix}/miners/${brandSlug}/${modelSlug}`;
}

const InvestmentOptimizer: React.FC<InvestmentOptimizerProps> = ({
  lang = 'de',
  catalogMiners,
  oracleSnapshot = null,
  initialElectricityCost = DEFAULT_ELECTRICITY_COST_USD,
  initialCurrency = 'USD',
}) => {
  const isDe = lang === 'de';

  const [budgetUsd, setBudgetUsd] = useState<number>(15000);
  const [electricityCost, setElectricityCost] = useState<number>(initialElectricityCost);
  const [homeElecBaseline, setHomeElecBaseline] = useState<number>(initialElectricityCost);
  const [selectedHostId, setSelectedHostId] = useState<string>('custom');
  const [activeCurrency, setActiveCurrency] = useState<Currency>(initialCurrency);
  const [coinFocus, setCoinFocus] = useState<CoinFocusMode>('auto');
  const [coolingFilter, setCoolingFilter] = useState<'all' | CoolingType>('all');
  const [focusedMinerId, setFocusedMinerId] = useState<string | null>(null);
  const [focusedUnitsCount, setFocusedUnitsCount] = useState<number>(1);

  useEffect(() => {
    const stored = readStoredGlobalParams(initialElectricityCost, initialCurrency);
    setElectricityCost(stored.electricityCost);
    setHomeElecBaseline(stored.electricityCost);
    setActiveCurrency(stored.currency);

    const params = new URLSearchParams(window.location.search);
    const minerParam = params.get('miner');
    if (minerParam) {
      setFocusedMinerId(minerParam);
      const found = catalogMiners.find((m) => m.id === minerParam || m.model_slug === minerParam);
      if (found && found.price > 15000) {
        setBudgetUsd(Math.ceil((found.price * 1.2) / 1000) * 1000);
      }
    }
  }, [initialElectricityCost, initialCurrency, catalogMiners]);

  useEffect(() => {
    const handleGlobalParamChange = (evt: Event) => {
      const customEvt = evt as CustomEvent<GlobalParamsPayload>;
      if (customEvt.detail) {
        setElectricityCost(customEvt.detail.electricityCost);
        setHomeElecBaseline(customEvt.detail.electricityCost);
        setSelectedHostId('custom');
        setActiveCurrency(customEvt.detail.currency);
      }
    };
    window.addEventListener(GLOBAL_PARAMS_EVENT, handleGlobalParamChange);
    return () => window.removeEventListener(GLOBAL_PARAMS_EVENT, handleGlobalParamChange);
  }, []);

  const isHostedMode = selectedHostId !== 'custom';
  const snapshotFreshness = evaluateSnapshotFreshness(oracleSnapshot?.fetchedAtIso);
  const oracleAvailable =
    oracleSnapshot !== null &&
    snapshotFreshness.status !== 'unavailable' &&
    snapshotFreshness.status !== 'expired';
  const fxRate =
    activeCurrency === 'USD'
      ? 1
      : oracleSnapshot?.fxRates?.[activeCurrency] ?? null;

  const formatDisplayUsd = (usdAmount: number | null): string => {
    if (usdAmount === null || fxRate === null) return '—';
    return formatCurrency(usdAmount * fxRate, activeCurrency);
  };

  const evaluateMinerForBudget = (
    miner: Miner,
    targetBudgetUsd: number,
    forcedUnits?: number
  ): EvaluatedCandidate | null => {
    const unitPriceUsd =
      typeof miner.price === 'number' && Number.isFinite(miner.price) && miner.price > 0
        ? miner.price
        : null;
    const unitsCount =
      forcedUnits ??
      (unitPriceUsd !== null ? Math.max(1, Math.floor(targetBudgetUsd / unitPriceUsd)) : 1);

    // F04 Hydro periphery awareness: if running Hydro at home (not hosted), include dry cooler/CDU capex
    const peripheryCapexUsd =
      !isHostedMode && miner.cooling === 'Hydro'
        ? miner.cooling_infra_spec?.periphery_capex_usd ?? 950
        : 0;

    const totalCapexUsd =
      unitPriceUsd !== null ? unitsCount * unitPriceUsd + peripheryCapexUsd : null;

    // F04 PUE factor applied ONCE inside calculateProfitability when self-hosted
    const pueOverheadFactor =
      !isHostedMode && miner.cooling === 'Hydro'
        ? (miner.cooling_infra_spec?.pue_overhead_factor ?? 0.05)
        : !isHostedMode && miner.cooling === 'Immersion'
        ? (miner.cooling_infra_spec?.pue_overhead_factor ?? 0.03)
        : 0;

    const hashrateBase =
      miner.hashrateBase ?? toBaseHashrate(miner.hashrate, miner.hashrateUnit) ?? 0;

    const profitResult = calculateProfitability({
      algorithm: miner.algorithm,
      hashrateBase,
      powerWatts: miner.power,
      electricityPrice: { value: electricityCost, currency: 'USD' },
      poolFeePct: DEFAULT_POOL_FEE_PCT,
      pueOverheadFactor,
      hardwarePriceUsd: totalCapexUsd !== null ? totalCapexUsd / unitsCount : null,
      snapshot: oracleSnapshot,
    });

    if (
      profitResult.status !== 'ok' ||
      profitResult.netRevenueUsdPerDay === null ||
      profitResult.electricityCostUsdPerDay === null ||
      profitResult.netProfitUsdPerDay === null
    ) {
      return null;
    }

    const dailyRevenueUsd = profitResult.netRevenueUsdPerDay * unitsCount;
    const dailyPowerCostUsd = profitResult.electricityCostUsdPerDay * unitsCount;
    const dailyNetProfitUsd = profitResult.netProfitUsdPerDay * unitsCount;
    const monthlyNetProfitUsd = dailyNetProfitUsd * 30;
    const roiDays =
      totalCapexUsd !== null && dailyNetProfitUsd > 0 ? totalCapexUsd / dailyNetProfitUsd : null;
    const breakEvenElecUsd = profitResult.breakEvenElectricityUsdPerKwh ?? 0;
    const efficiencyJPerUnit = miner.hashrate > 0 ? miner.power / miner.hashrate : 999;

    return {
      miner,
      unitPriceUsd,
      unitsCount,
      peripheryCapexUsd,
      totalCapexUsd,
      dailyRevenueUsd,
      dailyPowerCostUsd,
      dailyNetProfitUsd,
      monthlyNetProfitUsd,
      roiDays,
      breakEvenElecUsd,
      efficiencyJPerUnit,
    };
  };

  const focusedMinerCandidate = useMemo(() => {
    if (!focusedMinerId) return null;
    const found = catalogMiners.find(
      (m) => m.id === focusedMinerId || m.model_slug === focusedMinerId
    );
    if (!found) return null;
    return evaluateMinerForBudget(found, budgetUsd, focusedUnitsCount);
  }, [
    focusedMinerId,
    catalogMiners,
    oracleSnapshot,
    budgetUsd,
    electricityCost,
    isHostedMode,
    focusedUnitsCount,
  ]);

  // Filter active profit-lane candidates according to user's Coin Focus & Cooling Filter
  const activeCandidates = useMemo(() => {
    if (!oracleAvailable) return [];
    return catalogMiners
      .filter((m) => {
        const algo = m.algorithm.toLowerCase();
        const isSha = algo === 'sha-256' || algo === 'sha256';
        const isScrypt = algo === 'scrypt';
        if (!isSha && !isScrypt) return false;

        if (coinFocus === 'BTC' && !isSha) return false;
        if (coinFocus === 'LTC_DOGE' && !isScrypt) return false;
        if (coolingFilter !== 'all' && m.cooling !== coolingFilter) return false;

        return m.hashrate > 0 && m.power > 0;
      })
      .map((m) => evaluateMinerForBudget(m, budgetUsd))
      .filter((c): c is EvaluatedCandidate => {
        if (!c) return false;
        if (c.totalCapexUsd !== null && c.totalCapexUsd > budgetUsd * 1.35) return false;
        return true;
      });
  }, [
    catalogMiners,
    oracleSnapshot,
    oracleAvailable,
    budgetUsd,
    electricityCost,
    coinFocus,
    coolingFilter,
    isHostedMode,
  ]);

  // Strategy 1: Fastest ROI (only ranks by ROI when real price exists, otherwise falls back to highest net profit)
  const paybackChampion = useMemo(() => {
    const withRoi = activeCandidates.filter((c) => c.roiDays !== null && c.dailyNetProfitUsd > 0);
    if (withRoi.length > 0) {
      return [...withRoi].sort(
        (a, b) => (a.roiDays ?? Infinity) - (b.roiDays ?? Infinity) || b.dailyNetProfitUsd - a.dailyNetProfitUsd
      )[0] ?? null;
    }
    const profitable = activeCandidates.filter((c) => c.dailyNetProfitUsd > 0);
    const pool = profitable.length > 0 ? profitable : activeCandidates;
    return [...pool].sort((a, b) => b.dailyNetProfitUsd - a.dailyNetProfitUsd)[0] ?? null;
  }, [activeCandidates]);

  // Strategy 2: Highest Energy Efficiency & Break-Even Cushion (Halving Shield)
  const efficiencyChampion = useMemo(() => {
    return (
      [...activeCandidates]
        .filter((c) => c.miner.id !== paybackChampion?.miner.id)
        .sort((a, b) => b.breakEvenElecUsd - a.breakEvenElecUsd || a.efficiencyJPerUnit - b.efficiencyJPerUnit)[0] ??
      paybackChampion
    );
  }, [activeCandidates, paybackChampion]);

  // Strategy 3: Highest Daily Cashflow / Dual-Algorithm Alternative
  const cashflowOrSplitChampion = useMemo(() => {
    const differentAlgo = activeCandidates
      .filter(
        (c) =>
          c.miner.id !== paybackChampion?.miner.id &&
          c.miner.id !== efficiencyChampion?.miner.id
      )
      .sort((a, b) => b.dailyNetProfitUsd - a.dailyNetProfitUsd);
    return differentAlgo[0] ?? activeCandidates[0] ?? null;
  }, [activeCandidates, paybackChampion, efficiencyChampion]);

  const top10Leaderboard = useMemo(() => {
    return [...activeCandidates]
      .sort((a, b) => {
        if (a.roiDays !== null && b.roiDays !== null) {
          return a.roiDays - b.roiDays || b.dailyNetProfitUsd - a.dailyNetProfitUsd;
        }
        if (a.roiDays !== null) return -1;
        if (b.roiDays !== null) return 1;
        return b.dailyNetProfitUsd - a.dailyNetProfitUsd;
      })
      .slice(0, 8);
  }, [activeCandidates]);

  return (
    <div className="space-y-10 animate-fade-in">
      {/* 1. Hero & Parameter Cockpit */}
      <section className="bg-[#111827] border border-slate-800/90 rounded-2xl p-6 lg:p-8 space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-800 pb-5">
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-semibold">
              <Sparkles size={13} />
              <span>
                {isDe
                  ? 'Smart Investment & Flotten-ROI-Optimierer (F03 + F04)'
                  : 'Smart Investment & Fleet ROI Optimizer (F03 + F04)'}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
              {isDe
                ? 'ASIC Investment-Kalkulator & Automatische System-Empfehlung'
                : 'ASIC Investment Calculator & Automated System Recommendation'}
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              {isDe
                ? `Gib dein Kapitalbudget und deinen Stromtarif vor – oder wähle einen verifizierten Colocation-Standort. Das System berechnet über alle ${catalogMiners.length} Geräte den täglichen Netto-Ertrag, Break-Even-Puffer und ROI (sofern verifizierte Händlerpreise vorliegen).`
                : `Enter your capital budget and power tariff—or select a verified colocation facility. The engine evaluates all ${catalogMiners.length} machines to determine daily net profit, break-even cushion, and payback (where verified hardware prices exist).`}
            </p>
          </div>
        </div>

        {/* Interactive Parameter Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Control 1: Capital Budget */}
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-2.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
              {isDe ? '1. Investitionsbudget (USD)' : '1. Investment Budget (USD)'}
            </label>
            <input
              type="number"
              min="1000"
              max="500000"
              step="500"
              value={budgetUsd}
              onChange={(e) => setBudgetUsd(Math.max(500, Number.parseInt(e.target.value, 10) || 0))}
              className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 font-mono text-base font-bold tabular-nums"
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {[5000, 15000, 30000, 50000, 100000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBudgetUsd(preset)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                    budgetUsd === preset
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-bold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  ${(preset / 1000).toFixed(0)}k
                </button>
              ))}
            </div>
          </div>

          {/* Control 2: Power Rate & 1-Click Hosting */}
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-2.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
              {isDe ? '2. Strompreis ($/kWh) & Hosting' : '2. Power Rate ($/kWh) & Hosting'}
            </label>
            <input
              type="number"
              step="0.005"
              min="0"
              max="1"
              value={electricityCost}
              onChange={(e) => {
                setSelectedHostId('custom');
                setElectricityCost(Number.parseFloat(e.target.value) || 0);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-slate-950 text-slate-100 font-mono text-base font-bold tabular-nums"
            />
            <div className="flex flex-wrap gap-1 pt-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedHostId('custom');
                  setElectricityCost(homeElecBaseline);
                }}
                className={`px-2 py-0.5 rounded text-[10px] font-mono border flex items-center gap-1 cursor-pointer ${
                  selectedHostId === 'custom'
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800'
                }`}
              >
                <Home size={10} />
                <span>{isDe ? 'Eigener Tarif' : 'Own Rate'}</span>
              </button>
              {HOSTING_PROVIDERS.slice(0, 3).map((host) => (
                <button
                  key={host.id}
                  type="button"
                  onClick={() => {
                    setSelectedHostId(host.id);
                    setElectricityCost(host.pricePerKwh);
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono border flex items-center gap-1 cursor-pointer ${
                    selectedHostId === host.id
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 font-semibold'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Server size={10} />
                  <span>
                    {host.name.split(' ')[0]} (${host.pricePerKwh})
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Control 3: Coin Selection vs System Auto Recommendation */}
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-2.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
              {isDe ? '3. Coin-Wahl / System-Modus' : '3. Coin Choice / System Mode'}
            </label>
            <div className="space-y-1.5">
              {(
                [
                  {
                    id: 'auto',
                    de: '🤖 System-Empfehlung (Bester ROI)',
                    en: '🤖 System Auto-Recommend (Best ROI)',
                  },
                  {
                    id: 'BTC',
                    de: '₿ Nur Bitcoin (SHA-256 Fokus)',
                    en: '₿ Bitcoin Only (SHA-256 Focus)',
                  },
                  {
                    id: 'LTC_DOGE',
                    de: 'Ł+Ð Litecoin + Dogecoin (Scrypt)',
                    en: 'Ł+Ð Litecoin + Dogecoin (Scrypt)',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCoinFocus(opt.id)}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                    coinFocus === opt.id
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {isDe ? opt.de : opt.en}
                </button>
              ))}
            </div>
          </div>

          {/* Control 4: Cooling & Facility Infrastructure */}
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-4 space-y-2.5">
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
              {isDe ? '4. Kühlung & Infrastruktur' : '4. Cooling & Infrastructure'}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(['all', 'Air', 'Hydro', 'Immersion'] as const).map((cool) => (
                <button
                  key={cool}
                  type="button"
                  onClick={() => setCoolingFilter(cool)}
                  className={`px-2.5 py-2 rounded-lg text-xs font-mono border transition-colors cursor-pointer ${
                    coolingFilter === cool
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
                      : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {cool === 'all' ? (isDe ? 'Alle Bauarten' : 'All Types') : cool}
                </button>
              ))}
            </div>
            <p className="text-[11px] font-mono text-slate-500">
              {isDe
                ? 'Hydro berücksichtigt F04-PUE (+5%) & CDU-Aufwand im Eigenbetrieb.'
                : 'Hydro includes F04 PUE (+5%) & CDU capex when self-hosted.'}
            </p>
          </div>
        </div>
      </section>

      {!oracleAvailable && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 text-sm text-rose-200 space-y-1"
        >
          <div className="font-bold">
            {isDe ? 'Daten nicht verfügbar' : 'Data unavailable'}
          </div>
          <p className="text-xs text-rose-200/80">
            {isDe
              ? 'Live-Orakel-Daten fehlen oder sind älter als 6 Stunden. Der Rechner ist deaktiviert.'
              : 'Live oracle data is missing or older than 6 hours. Optimizer disabled.'}
          </p>
        </div>
      )}

      {/* 2. Optional Focused Single-Miner Spotlight (when opened via "ROI & Investment ↗" on a Miner) */}
      {oracleAvailable && focusedMinerCandidate && (
        <section className="bg-[#111827] border-2 border-emerald-500/50 rounded-2xl p-6 lg:p-8 space-y-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-xl bg-[#0B0F17] border border-slate-800 p-2 flex items-center justify-center">
                {focusedMinerCandidate.miner.imageUrl ? (
                  <img
                    src={focusedMinerCandidate.miner.imageUrl}
                    alt={focusedMinerCandidate.miner.name}
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <Cpu size={22} className="text-emerald-400" />
                )}
              </div>
              <div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-[11px] font-mono font-bold">
                  {isDe
                    ? 'Ausgewählte Maschine zur ROI-Kalkulation'
                    : 'Selected Machine for ROI Calculation'}
                </span>
                <h2 className="text-xl font-bold text-slate-100 mt-1">
                  {focusedMinerCandidate.miner.name} ({focusedMinerCandidate.miner.hashrate}{' '}
                  {focusedMinerCandidate.miner.hashrateUnit})
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 bg-[#0B0F17] border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-mono">
                <span className="text-slate-400">{isDe ? 'Stückzahl:' : 'Units:'}</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={focusedUnitsCount}
                  onChange={(e) =>
                    setFocusedUnitsCount(Math.max(1, Number.parseInt(e.target.value, 10) || 1))
                  }
                  className="w-14 px-2 py-0.5 rounded bg-slate-950 border border-slate-700 text-slate-100 font-bold text-center"
                />
              </div>

              <ProfitAlertModal
                lang={lang}
                initialMiner={{
                  id: focusedMinerCandidate.miner.id,
                  name: focusedMinerCandidate.miner.name,
                  algorithm: focusedMinerCandidate.miner.algorithm,
                  defaultDailyNetUsd: focusedMinerCandidate.dailyNetProfitUsd,
                }}
                catalogMiners={catalogMiners}
                defaultElectricityUsd={electricityCost}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 font-mono tabular-nums">
            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 block">
                {isDe ? 'Gesamt-Investment' : 'Total CAPEX'}
              </span>
              <span className="text-base font-bold text-slate-100 mt-1 block">
                {focusedMinerCandidate.totalCapexUsd !== null
                  ? formatDisplayUsd(focusedMinerCandidate.totalCapexUsd)
                  : isDe
                  ? 'Kein Preis'
                  : 'No price'}
              </span>
            </div>
            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 block">
                {isDe ? 'Netto-Profit / Tag' : 'Net Profit / Day'}
              </span>
              <span
                className={`text-base font-bold mt-1 block ${
                  focusedMinerCandidate.dailyNetProfitUsd >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {formatDisplayUsd(focusedMinerCandidate.dailyNetProfitUsd)}
              </span>
            </div>
            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 block">
                {isDe ? 'Netto-Profit / Monat' : 'Net Profit / Month'}
              </span>
              <span
                className={`text-base font-bold mt-1 block ${
                  focusedMinerCandidate.monthlyNetProfitUsd >= 0
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {formatDisplayUsd(focusedMinerCandidate.monthlyNetProfitUsd)}
              </span>
            </div>
            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 block">
                {isDe ? 'Amortisation (ROI*)' : 'Payback (ROI*)'}
              </span>
              <span className="text-base font-bold text-slate-100 mt-1 block">
                {focusedMinerCandidate.roiDays !== null
                  ? `${Math.ceil(focusedMinerCandidate.roiDays)} ${isDe ? 'Tage' : 'Days'}`
                  : '—'}
              </span>
            </div>
            <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
              <span className="text-[11px] text-slate-400 block">
                {isDe ? 'Break-Even-Strom' : 'Break-Even Power'}
              </span>
              <span className="text-base font-bold text-amber-300 mt-1 block">
                ${focusedMinerCandidate.breakEvenElecUsd.toFixed(3)}/kWh
              </span>
            </div>
          </div>
        </section>
      )}

      {/* 3. Three System Strategy Recommendations */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-slate-100">
              {isDe
                ? `System-Empfehlungen für $${budgetUsd.toLocaleString('en-US')} Budget (@ $${electricityCost.toFixed(
                    3
                  )}/kWh)`
                : `System Recommendations for $${budgetUsd.toLocaleString('en-US')} Budget (@ $${electricityCost.toFixed(
                    3
                  )}/kWh)`}
            </h2>
            <p className="text-xs font-mono text-slate-400">
              {isDe
                ? 'Mathematische Allokation auf Basis des aktuellen F03-Orakel-Snapshots'
                : 'Mathematical allocation based on the current F03 oracle snapshot'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {[
            {
              key: 'roi',
              badgeDe: 'Empfehlung #1 · Schnellster ROI',
              badgeEn: 'Recommendation #1 · Fastest Payback',
              icon: TrendingUp,
              accent: 'border-emerald-500/40',
              candidate: paybackChampion,
            },
            {
              key: 'eff',
              badgeDe: 'Empfehlung #2 · Höchste Effizienz & Puffer',
              badgeEn: 'Recommendation #2 · Best Efficiency & Cushion',
              icon: ShieldCheck,
              accent: 'border-sky-500/40',
              candidate: efficiencyChampion,
            },
            {
              key: 'cash',
              badgeDe: 'Empfehlung #3 · Cashflow-Alternative',
              badgeEn: 'Recommendation #3 · Cashflow Alternative',
              icon: Layers,
              accent: 'border-amber-500/40',
              candidate: cashflowOrSplitChampion,
            },
          ].map(({ key, badgeDe, badgeEn, icon: Icon, accent, candidate }) => {
            if (!candidate) return null;
            const detailUrl = getMinerDetailHref(candidate.miner, lang);
            return (
              <div
                key={key}
                className={`bg-[#111827] border ${accent} rounded-2xl p-6 flex flex-col justify-between space-y-5`}
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#0B0F17] border border-slate-800 text-xs font-mono font-semibold text-emerald-300">
                      <Icon size={13} />
                      <span>{isDe ? badgeDe : badgeEn}</span>
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      {candidate.miner.algorithm}
                    </span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-xl bg-[#0B0F17] border border-slate-800 p-2 flex items-center justify-center flex-shrink-0">
                      {candidate.miner.imageUrl ? (
                        <img
                          src={candidate.miner.imageUrl}
                          alt={candidate.miner.name}
                          className="hover-turntable-360 max-h-full max-w-full object-contain"
                        />
                      ) : (
                        <span className="text-xs font-mono text-slate-500">ASIC</span>
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-mono text-emerald-400 font-bold">
                        {candidate.unitsCount}× {isDe ? 'Einheiten empfohlen' : 'Units Recommended'}
                      </div>
                      <h3 className="text-lg font-bold text-slate-100 leading-snug">
                        {candidate.miner.name}
                      </h3>
                      <div className="text-xs font-mono text-slate-400">
                        {candidate.miner.hashrate * candidate.unitsCount}{' '}
                        {candidate.miner.hashrateUnit} {isDe ? 'Gesamt' : 'Total'} ·{' '}
                        {((candidate.miner.power * candidate.unitsCount) / 1000).toFixed(1)} kW
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 text-xs font-mono tabular-nums">
                    <div className="bg-[#0B0F17] border border-slate-800/90 rounded-xl p-3">
                      <span className="text-slate-500 block">
                        {isDe ? 'Hardware-CAPEX' : 'Total CAPEX'}
                      </span>
                      <span className="text-slate-100 font-bold text-sm mt-0.5 block">
                        {candidate.totalCapexUsd !== null
                          ? formatDisplayUsd(candidate.totalCapexUsd)
                          : isDe
                          ? 'Kein Preis'
                          : 'No price'}
                      </span>
                    </div>
                    <div className="bg-[#0B0F17] border border-slate-800/90 rounded-xl p-3">
                      <span className="text-slate-500 block">
                        {isDe ? 'Amortisation (ROI*)' : 'Est. Payback (ROI*)'}
                      </span>
                      <span className="text-emerald-400 font-bold text-sm mt-0.5 block">
                        {candidate.roiDays !== null
                          ? `${Math.ceil(candidate.roiDays)} ${isDe ? 'Tage' : 'Days'}`
                          : '—'}
                      </span>
                    </div>
                    <div className="bg-[#0B0F17] border border-slate-800/90 rounded-xl p-3">
                      <span className="text-slate-500 block">
                        {isDe ? 'Netto / Monat' : 'Net / Month'}
                      </span>
                      <span
                        className={`font-bold text-sm mt-0.5 block ${
                          candidate.monthlyNetProfitUsd >= 0
                            ? 'text-emerald-400'
                            : 'text-rose-400'
                        }`}
                      >
                        {formatDisplayUsd(candidate.monthlyNetProfitUsd)}
                      </span>
                    </div>
                    <div className="bg-[#0B0F17] border border-slate-800/90 rounded-xl p-3">
                      <span className="text-slate-500 block">
                        {isDe ? 'Break-Even-Strom' : 'Break-Even Power'}
                      </span>
                      <span className="text-amber-300 font-bold text-sm mt-0.5 block">
                        ${candidate.breakEvenElecUsd.toFixed(3)}/kWh
                      </span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                  <ProfitAlertModal
                    lang={lang}
                    initialMiner={{
                      id: candidate.miner.id,
                      name: candidate.miner.name,
                      algorithm: candidate.miner.algorithm,
                      defaultDailyNetUsd: candidate.dailyNetProfitUsd / candidate.unitsCount,
                    }}
                    catalogMiners={catalogMiners}
                    defaultElectricityUsd={electricityCost}
                  />

                  <a
                    href={detailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B0F17] hover:bg-slate-900 border border-slate-700 text-xs font-mono text-slate-200 transition-colors"
                  >
                    <span>{isDe ? 'Produktseite' : 'Product Page'}</span>
                    <ArrowUpRight size={13} />
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Top-8 ROI Ranking Table for the Chosen Parameters */}
      <section className="bg-[#111827] border border-slate-800/90 rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 bg-[#0B0F17]/60 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-100">
            {isDe
              ? 'Top-8 ROI-Vergleichstabelle für deine Parameter'
              : 'Top-8 ROI Ranking Table for Your Parameters'}
          </h2>
          <span className="text-xs font-mono text-slate-400">
            * {ROI_STATIONARY_LABEL[lang]}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs font-mono tabular-nums">
            <thead>
              <tr className="bg-[#0B0F17] text-slate-400 uppercase border-b border-slate-800">
                <th className="p-3.5">{isDe ? 'Modell & Allokation' : 'Model & Allocation'}</th>
                <th className="p-3.5">{isDe ? 'Algorithmus' : 'Algorithm'}</th>
                <th className="p-3.5 text-right">{isDe ? 'CAPEX Gesamt' : 'Total CAPEX'}</th>
                <th className="p-3.5 text-right">{isDe ? 'Netto / Tag' : 'Net / Day'}</th>
                <th className="p-3.5 text-right">{isDe ? 'Netto / Monat' : 'Net / Month'}</th>
                <th className="p-3.5 text-right">Break-Even</th>
                <th className="p-3.5 text-right">ROI*</th>
                <th className="p-3.5 text-right">{isDe ? 'Alarm' : 'Alert'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {top10Leaderboard.map((row) => (
                <tr key={row.miner.id} className="hover:bg-slate-900/50">
                  <td className="p-3.5 font-sans">
                    <a
                      href={getMinerDetailHref(row.miner, lang)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-bold text-slate-100 hover:text-emerald-400 transition-colors"
                    >
                      {row.unitsCount}× {row.miner.name} ↗
                    </a>
                  </td>
                  <td className="p-3.5 text-slate-300">{row.miner.algorithm}</td>
                  <td className="p-3.5 text-right text-slate-200">
                    {row.totalCapexUsd !== null
                      ? formatDisplayUsd(row.totalCapexUsd)
                      : '—'}
                  </td>
                  <td
                    className={`p-3.5 text-right font-bold ${
                      row.dailyNetProfitUsd >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {formatDisplayUsd(row.dailyNetProfitUsd)}
                  </td>
                  <td
                    className={`p-3.5 text-right ${
                      row.monthlyNetProfitUsd >= 0 ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {formatDisplayUsd(row.monthlyNetProfitUsd)}
                  </td>
                  <td className="p-3.5 text-right text-amber-300">
                    ${row.breakEvenElecUsd.toFixed(3)}/kWh
                  </td>
                  <td className="p-3.5 text-right text-slate-200">
                    {row.roiDays !== null
                      ? `${Math.ceil(row.roiDays)} ${isDe ? 'Tage' : 'd'}`
                      : '—'}
                  </td>
                  <td className="p-3.5 text-right">
                    <ProfitAlertModal
                      lang={lang}
                      initialMiner={{
                        id: row.miner.id,
                        name: row.miner.name,
                        algorithm: row.miner.algorithm,
                        defaultDailyNetUsd: row.dailyNetProfitUsd / row.unitsCount,
                      }}
                      catalogMiners={catalogMiners}
                      defaultElectricityUsd={electricityCost}
                      buttonClassName="px-2.5 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[11px] font-mono inline-flex items-center gap-1 cursor-pointer"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 5. Dedicated Inline Profitability & Break-Even Email Alert Center */}
      <ProfitAlertModal
        lang={lang}
        catalogMiners={catalogMiners}
        defaultElectricityUsd={electricityCost}
        inlineMode={true}
      />
    </div>
  );
};

export default InvestmentOptimizer;
