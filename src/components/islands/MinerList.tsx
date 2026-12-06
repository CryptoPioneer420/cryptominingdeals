import React, { useState, useEffect, useMemo } from 'react';
import { Search, ArrowUp, ArrowDown, Scale, Heart } from 'lucide-react';
import { AppSettings, SortField, SortDirection, CoolingType, Miner, Currency } from '@/types';
import {
  formatCurrency,
  getTranslation,
  ROI_STATIONARY_LABEL,
} from '@/utils';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';
import {
  calculateProfitability,
  toBaseHashrate,
  DEFAULT_POOL_FEE_PCT,
  type LiveOracleSnapshot,
  type ProfitabilityResult,
} from '@/core/profitability';
import { ALTCOIN_PROFIT_DISABLED_NOTICE } from '@/config/gates';
import { useMiners } from '@/context/MinerContext';
import { useWatchlist } from '@/context/WatchlistContext';
import { useAuth } from '@/context/AuthContext';
import {
  GLOBAL_PARAMS_EVENT,
  readStoredGlobalParams,
  type GlobalParamsPayload,
} from './GlobalParamBar';

interface MinerListProps {
  settings: AppSettings;
  initialCoolingFilter?: CoolingType | null;
  catalogMiners?: Miner[];
  oracleSnapshot?: LiveOracleSnapshot | null;
}

function getMinerDetailHref(miner: Miner, lang: 'en' | 'de'): string {
  const prefix = lang === 'de' ? '/de' : '';
  const brandSlug =
    miner.brand_slug ||
    miner.manufacturer.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') ||
    'unknown';
  const modelSlug = miner.model_slug || miner.id;
  return `${prefix}/miners/${brandSlug}/${modelSlug}`;
}

const MinerList: React.FC<MinerListProps> = ({
  settings,
  initialCoolingFilter = null,
  catalogMiners,
  oracleSnapshot = null,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<CoolingType | null>(initialCoolingFilter);
  const t = (key: string) => getTranslation(settings.language, 'miners', key);
  const tc = (key: string) => getTranslation(settings.language, 'categories', key);
  const { miners: contextMiners, compareList, toggleCompare } = useMiners();
  const miners = catalogMiners && catalogMiners.length > 0 ? catalogMiners : contextMiners;
  const { isInWatchlist, toggleWatchlist } = useWatchlist();
  const { user } = useAuth();

  const [activeElectricityCost, setActiveElectricityCost] = useState<number>(
    settings.electricityCost
  );
  const [activeCurrency, setActiveCurrency] = useState<Currency>(settings.currency);

  const [searchTerm, setSearchTerm] = useState('');
  const [algoFilter, setAlgoFilter] = useState<string[]>([]);
  const [coinFilter, setCoinFilter] = useState<string[]>([]);
  const [coolingFilterState, setCoolingFilterState] = useState<string>(
    initialCoolingFilter || 'all'
  );

  const [sortField, setSortField] = useState<SortField>('profit');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const PAGE_SIZE = 50;
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const coolingParam = params.get('cooling') as CoolingType | null;
    if (coolingParam) {
      setCategoryFilter(coolingParam);
      setCoolingFilterState(coolingParam);
    }
    const stored = readStoredGlobalParams(settings.electricityCost, settings.currency);
    setActiveElectricityCost(stored.electricityCost);
    setActiveCurrency(stored.currency);
  }, [settings.electricityCost, settings.currency]);

  useEffect(() => {
    const handleGlobalParamChange = (evt: Event) => {
      const customEvt = evt as CustomEvent<GlobalParamsPayload>;
      if (customEvt.detail) {
        setActiveElectricityCost(customEvt.detail.electricityCost);
        setActiveCurrency(customEvt.detail.currency);
      }
    };
    window.addEventListener(GLOBAL_PARAMS_EVENT, handleGlobalParamChange);
    return () => window.removeEventListener(GLOBAL_PARAMS_EVENT, handleGlobalParamChange);
  }, []);

  const allAlgorithms = Array.from(new Set(miners.map((m) => m.algorithm))) as string[];

  const processedMiners = useMemo(() => {
    return miners.map((miner) => {
      const hashrateBase =
        miner.hashrateBase ?? toBaseHashrate(miner.hashrate, miner.hashrateUnit) ?? 0;
      const pueOverheadFactor =
        miner.cooling === 'Hydro'
          ? (miner.cooling_infra_spec?.pue_overhead_factor ?? 0.05)
          : miner.cooling === 'Immersion'
          ? (miner.cooling_infra_spec?.pue_overhead_factor ?? 0.03)
          : 0;
      const profitResult: ProfitabilityResult = calculateProfitability({
        algorithm: miner.algorithm,
        hashrateBase,
        powerWatts: miner.power,
        electricityPrice: {
          value: activeElectricityCost,
          currency: activeCurrency,
        },
        poolFeePct: settings.poolFee ?? DEFAULT_POOL_FEE_PCT,
        pueOverheadFactor,
        hardwarePriceUsd: miner.price > 0 ? miner.price : null,
        snapshot: oracleSnapshot,
      });

      return {
        ...miner,
        profitResult,
      };
    });
  }, [miners, oracleSnapshot, activeElectricityCost, activeCurrency, settings.poolFee]);

  const filteredMiners = useMemo(() => {
    let result = processedMiners;

    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(
        (m) =>
          m.name.toLowerCase().includes(lower) || m.manufacturer.toLowerCase().includes(lower)
      );
    }

    if (algoFilter.length > 0) {
      result = result.filter((m) => algoFilter.includes(m.algorithm));
    }

    if (coinFilter.length > 0) {
      result = result.filter(
        (m) => m.minableCoins && m.minableCoins.some((c) => coinFilter.includes(c))
      );
    }

    if (coolingFilterState !== 'all') {
      result = result.filter((m) => m.cooling === coolingFilterState);
    }

    return result.sort((a, b) => {
      // Non-ok profit lanes always sort below active profit lanes when sorting by profit or roi
      if (sortField === 'profit' || sortField === 'roi') {
        const aOk = a.profitResult.status === 'ok';
        const bOk = b.profitResult.status === 'ok';
        if (!aOk && bOk) return 1;
        if (aOk && !bOk) return -1;
      }

      let valA: number | string = 0;
      let valB: number | string = 0;

      switch (sortField) {
        case 'profit':
          valA = a.profitResult.netProfitPerDay ?? -Infinity;
          valB = b.profitResult.netProfitPerDay ?? -Infinity;
          break;
        case 'hashrate':
          valA = a.hashrateBase ?? a.hashrate;
          valB = b.hashrateBase ?? b.hashrate;
          break;
        case 'power':
          valA = a.power;
          valB = b.power;
          break;
        case 'name':
          valA = a.name;
          valB = b.name;
          break;
        case 'roi':
          if (a.profitResult.roiDays === null && b.profitResult.roiDays === null) return 0;
          if (a.profitResult.roiDays === null) return 1;
          if (b.profitResult.roiDays === null) return -1;
          valA = a.profitResult.roiDays;
          valB = b.profitResult.roiDays;
          break;
      }

      if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
      if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
      return 0;
    });
  }, [
    processedMiners,
    searchTerm,
    algoFilter,
    coinFilter,
    coolingFilterState,
    sortField,
    sortDirection,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredMiners.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMiners = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredMiners.slice(start, start + PAGE_SIZE);
  }, [filteredMiners, safePage]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, algoFilter, coinFilter, coolingFilterState, sortField, sortDirection]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const toggleAlgoFilter = (algo: string) => {
    setAlgoFilter((prev) =>
      prev.includes(algo) ? prev.filter((a) => a !== algo) : [...prev, algo]
    );
  };

  const toggleCoinFilter = (coin: string) => {
    setCoinFilter((prev) =>
      prev.includes(coin) ? prev.filter((c) => c !== coin) : [...prev, coin]
    );
  };

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? (
      <ArrowUp size={14} className="ml-1 inline text-emerald-400" />
    ) : (
      <ArrowDown size={14} className="ml-1 inline text-emerald-400" />
    );
  };

  let categoryInfo = null;
  if (coolingFilterState === 'Air') {
    categoryInfo = { title: tc('airTitle'), desc: tc('airDesc') };
  } else if (coolingFilterState === 'Hydro') {
    categoryInfo = { title: tc('hydroTitle'), desc: tc('hydroDesc') };
  } else if (coolingFilterState === 'Immersion') {
    categoryInfo = { title: tc('immersionTitle'), desc: tc('immersionDesc') };
  }

  const uiLang: 'de' | 'en' = settings.language === 'de' ? 'de' : 'en';
  const disabledNoticeText = ALTCOIN_PROFIT_DISABLED_NOTICE[uiLang];
  const roiStationaryNote = ROI_STATIONARY_LABEL[uiLang];

  return (
    <div className="space-y-6 animate-fade-in">
      {categoryInfo && (
        <div className="bg-[#111827] border border-slate-800/80 rounded-xl p-8 text-slate-100 mb-6">
          <h1 className="text-3xl font-bold mb-2">{categoryInfo.title}</h1>
          <p className="text-slate-400">{categoryInfo.desc}</p>
        </div>
      )}

      <div className="flex flex-col md:flex-row justify-between items-end md:items-center gap-4">
        {!categoryInfo && (
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-2xl font-bold text-slate-100">
                {uiLang === 'de'
                  ? 'Hardware Directory & Yield Matrix'
                  : 'Hardware Directory & Yield Matrix'}
              </h2>
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-md bg-[#111827] border nordic-border text-slate-400">
                {uiLang === 'de' ? 'STROM:' : 'POWER:'} {activeCurrency === 'EUR' ? '€' : '$'}
                {activeElectricityCost.toFixed(3)} / kWh
              </span>
            </div>
            <p className="text-slate-400 font-mono text-xs mt-1">
              {t('found').replace('{count}', filteredMiners.length.toString())} ·{' '}
              {uiLang === 'de'
                ? 'Sortiert nach thermodynamischer Effizienz & Netto-Ertrag'
                : 'Ranked by thermodynamic efficiency and clean energy payback horizon'}
            </p>
          </div>
        )}
      </div>

      <div className="bg-[#111827] p-4 rounded-xl shadow-sm border border-slate-800/80 flex flex-col gap-4">
        <div className="flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400"
              size={18}
            />
            <input
              type="text"
              placeholder={t('searchPlaceholder')}
              className="w-full pl-10 pr-4 py-2 border border-slate-700/80 rounded-lg focus:ring-2 focus:ring-emerald-500 bg-[#0B0F17] text-slate-100 placeholder-slate-500"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          {!categoryFilter && (
            <div className="flex gap-2">
              {['all', 'Air', 'Hydro', 'Immersion'].map((type: string) => (
                <button
                  key={type}
                  onClick={() => setCoolingFilterState(type)}
                  className={`px-3 py-2 rounded-lg text-xs font-mono font-medium transition-colors border ${
                    coolingFilterState === type
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                      : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  {type === 'all' ? t('all') : tc(type)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs font-mono font-semibold text-slate-400 uppercase mr-2">
            {t('filterAlgo')}:
          </span>
          {allAlgorithms.map((algo) => (
            <button
              key={algo}
              onClick={() => toggleAlgoFilter(algo)}
              className={`px-3 py-1 rounded-full text-xs font-mono border transition-colors ${
                algoFilter.includes(algo)
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {algo}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-xs font-mono font-semibold text-slate-400 uppercase mr-2">
            {t('filterCoin')}:
          </span>
          {['BTC', 'LTC', 'DOGE', 'ZEC', 'ALEO', 'ALPH'].map((coin) => (
            <button
              key={coin}
              onClick={() => toggleCoinFilter(coin)}
              className={`px-3 py-1 rounded-full text-xs font-mono border transition-colors ${
                coinFilter.includes(coin)
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                  : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {coin}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-[#111827] rounded-xl shadow-sm border border-slate-800/80 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0B0F17] text-slate-400 text-xs font-mono uppercase tracking-wider border-b border-slate-800">
                <th className="p-4 w-12 text-center">
                  <Scale size={16} className="mx-auto" />
                </th>
                <th
                  className="p-4 cursor-pointer hover:bg-slate-900"
                  onClick={() => handleSort('name')}
                >
                  {t('title')} <SortIcon field="name" />
                </th>
                <th className="p-4 hidden sm:table-cell">{t('release')}</th>
                <th className="p-4 hidden md:table-cell">Coin</th>
                <th
                  className="p-4 cursor-pointer hover:bg-slate-900"
                  onClick={() => handleSort('hashrate')}
                >
                  Hashrate <SortIcon field="hashrate" />
                </th>
                <th
                  className="p-4 cursor-pointer hover:bg-slate-900"
                  onClick={() => handleSort('power')}
                >
                  {t('power')} <SortIcon field="power" />
                </th>
                <th className="p-4 hidden md:table-cell">{t('filterCooling')}</th>
                <th
                  className="p-4 text-right cursor-pointer hover:bg-slate-900"
                  onClick={() => handleSort('profit')}
                >
                  {t('profit')} <SortIcon field="profit" />
                </th>
                <th
                  className="p-4 text-right cursor-pointer hover:bg-slate-900"
                  onClick={() => handleSort('roi')}
                  title={roiStationaryNote}
                >
                  ROI* <SortIcon field="roi" />
                </th>
                {user && (
                  <th className="p-4 w-10">
                    <Heart size={14} className="mx-auto text-slate-400" />
                  </th>
                )}
                <th className="p-4"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {paginatedMiners.map((miner) => {
                const detailHref = getMinerDetailHref(miner, uiLang);
                return (
                  <tr
                    key={miner.id}
                    className={`transition-colors cursor-pointer group ${
                      compareList.includes(miner.id)
                        ? 'bg-emerald-950/20'
                        : 'hover:bg-slate-900/60'
                    }`}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).tagName !== 'INPUT') {
                        window.location.href = detailHref;
                      }
                    }}
                  >
                    <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={compareList.includes(miner.id)}
                        onChange={() => toggleCompare(miner.id)}
                        className="w-4 h-4 text-emerald-500 rounded focus:ring-emerald-500 border-slate-700 bg-slate-950 cursor-pointer"
                      />
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-3.5">
                        <div className="turntable-stage w-12 h-12 rounded-lg bg-[#0B0F17] border border-slate-800/90 p-1.5 flex items-center justify-center flex-shrink-0">
                          {miner.imageUrl ? (
                            <img
                              src={optimizeCloudinaryUrl(miner.imageUrl, 96)}
                              alt={miner.name}
                              width={40}
                              height={40}
                              loading="lazy"
                              decoding="async"
                              className="hover-turntable-360 max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <span className="text-[10px] font-mono text-slate-500">ASIC</span>
                          )}
                        </div>
                        <div>
                          <div className="font-bold text-slate-100 group-hover:text-emerald-400 transition-colors">
                            {miner.name}
                          </div>
                          <div className="text-xs font-mono text-slate-400">
                            {miner.manufacturer} • {miner.algorithm}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-sm font-mono tabular-nums text-slate-400 hidden sm:table-cell">
                      {miner.releaseDate}
                    </td>
                    <td className="p-4 hidden md:table-cell">
                      <span className="inline-block px-2 py-0.5 bg-amber-500/15 text-amber-300 border border-amber-500/30 text-xs font-mono font-bold rounded">
                        {miner.minableCoins[0]}
                      </span>
                    </td>
                    <td className="p-4 text-slate-200 font-mono tabular-nums font-medium">
                      {miner.hashrate}{' '}
                      <span className="text-xs text-slate-400">
                        {miner.hashrateUnit}
                      </span>
                    </td>
                    <td className="p-4 font-mono tabular-nums">
                      <div className="text-slate-200">{miner.power}W</div>
                      {miner.hashrate > 0 && (
                        <div className="mt-1 space-y-1">
                          <div className="text-[11px] text-emerald-400 font-semibold">
                            {miner.efficiencyLabel ??
                              `${(miner.power / miner.hashrate).toFixed(1)} J/${miner.hashrateUnit.replace(
                                '/s',
                                ''
                              )}`}
                          </div>
                          <div className="w-20 h-1 bg-slate-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-500 rounded-full"
                              style={{
                                width: `${Math.max(
                                  18,
                                  Math.min(
                                    100,
                                    100 - Math.min(80, (miner.power / miner.hashrate) * 1.8)
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="p-4 hidden md:table-cell text-xs font-mono text-slate-300">
                      <span className="px-2 py-0.5 rounded bg-[#0B0F17] border border-slate-800">
                        {miner.cooling}
                      </span>
                    </td>
                    {miner.profitResult.status === 'unsupported' ? (
                      <td
                        colSpan={2}
                        className="p-4 text-right text-xs text-amber-300 bg-amber-950/20 max-w-xs"
                      >
                        {disabledNoticeText}
                      </td>
                    ) : miner.profitResult.status === 'unavailable' ? (
                      <td
                        colSpan={2}
                        className="p-4 text-right text-xs text-slate-400 bg-slate-900/40 max-w-xs"
                      >
                        {uiLang === 'de' ? 'Daten nicht verfügbar' : 'Data unavailable'}
                      </td>
                    ) : (
                      <>
                        <td className="p-4 text-right font-mono tabular-nums">
                          <div
                            className={`font-bold text-base ${
                              (miner.profitResult.netProfitPerDay ?? 0) >= 0
                                ? 'text-emerald-400'
                                : 'text-rose-400'
                            }`}
                          >
                            {formatCurrency(miner.profitResult.netProfitPerDay ?? 0, activeCurrency)}
                          </div>
                          <div className="text-xs text-slate-400">
                            Rev: {formatCurrency(miner.profitResult.netRevenuePerDay ?? 0, activeCurrency)}
                          </div>
                          {miner.profitResult.breakEvenElectricityPerKwh !== null && (
                            <div className="text-[10px] text-amber-300/90 mt-0.5">
                              Break-Even:{' '}
                              {formatCurrency(
                                miner.profitResult.breakEvenElectricityPerKwh,
                                activeCurrency
                              )}
                              /kWh
                            </div>
                          )}
                        </td>
                        <td className="p-4 text-right font-mono tabular-nums text-slate-300">
                          {miner.price > 0 && (
                            <div className="text-xs font-bold text-slate-100">
                              {uiLang === 'de' ? 'ab ' : 'from '}
                              {formatCurrency(
                                miner.price *
                                  (activeCurrency === 'USD'
                                    ? 1
                                    : oracleSnapshot?.fxRates?.[activeCurrency] ?? 1),
                                activeCurrency === 'USD' || oracleSnapshot?.fxRates?.[activeCurrency]
                                  ? activeCurrency
                                  : 'USD'
                              )}
                            </div>
                          )}
                          <div className={miner.price > 0 ? 'text-[11px] text-slate-400' : ''}>
                            {miner.profitResult.roiDays === null ? (
                              <span className="text-slate-500">—</span>
                            ) : (
                              `${Math.ceil(miner.profitResult.roiDays)} ${t('days').toLowerCase()}`
                            )}
                          </div>
                        </td>
                      </>
                    )}
                    {user && (
                      <td className="p-4 text-center" onClick={(e) => e.stopPropagation()}>
                        <button
                          onClick={() => toggleWatchlist(miner.id)}
                          className="p-1 rounded-full hover:bg-slate-800 transition"
                          title={
                            isInWatchlist(miner.id) ? 'Remove from watchlist' : 'Add to watchlist'
                          }
                        >
                          <Heart
                            size={16}
                            className={
                              isInWatchlist(miner.id)
                                ? 'text-rose-500 fill-rose-500'
                                : 'text-slate-400 hover:text-rose-400'
                            }
                          />
                        </button>
                      </td>
                    )}
                    <td className="p-4 text-right">
                      <div
                        className="inline-flex items-center justify-end gap-1.5"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <a
                          href={`${
                            uiLang === 'de' ? '/de' : ''
                          }/investment-calculator?miner=${encodeURIComponent(miner.id)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={
                            uiLang === 'de'
                              ? 'ROI & Investment für dieses Gerät im neuen Tab kalkulieren'
                              : 'Calculate ROI & Investment for this machine in a new tab'
                          }
                          className="inline-block px-2.5 py-1 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 rounded-lg text-xs font-mono font-semibold text-emerald-300 transition-colors whitespace-nowrap"
                        >
                          {uiLang === 'de' ? 'ROI / Invest ↗' : 'ROI / Invest ↗'}
                        </a>
                        <a
                          href={detailHref}
                          className="inline-block px-3 py-1 bg-[#0B0F17] border border-slate-800 rounded-lg text-xs font-mono font-medium text-slate-300 group-hover:bg-emerald-600 group-hover:text-white group-hover:border-emerald-500 transition-all whitespace-nowrap"
                        >
                          Details
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredMiners.length === 0 && (
                <tr>
                  <td
                    colSpan={user ? 11 : 10}
                    className="p-12 text-center text-slate-400 font-mono"
                  >
                    No miners found matching your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 bg-[#0B0F17] border-t border-slate-800/80 text-xs font-mono text-slate-400 flex flex-wrap items-center justify-between gap-3">
          <span>* {roiStationaryNote}</span>
          {filteredMiners.length > PAGE_SIZE && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                {uiLang === 'de' ? 'Zurück' : 'Prev'}
              </button>
              <span className="tabular-nums text-slate-300">
                {uiLang === 'de'
                  ? `Seite ${safePage} / ${totalPages} (${filteredMiners.length} Modelle)`
                  : `Page ${safePage} / ${totalPages} (${filteredMiners.length} models)`}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                className="px-2.5 py-1 rounded border border-slate-700 bg-slate-900 text-slate-200 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              >
                {uiLang === 'de' ? 'Weiter' : 'Next'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MinerList;
