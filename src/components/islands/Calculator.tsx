import React, { useState, useEffect, useMemo } from 'react';
import { Server, Home } from 'lucide-react';
import { AppSettings, Miner, Currency } from '@/types';
import {
  formatCurrency,
  getTranslation,
  ROI_STATIONARY_LABEL,
  LTC_ONLY_FALLBACK_LABEL,
} from '@/utils';
import {
  isAlgorithmProfitLaneEnabled,
  ALTCOIN_PROFIT_DISABLED_NOTICE,
} from '@/config/gates';
import {
  calculateProfitability,
  toBaseHashrate,
  DEFAULT_POOL_FEE_PCT,
  type LiveOracleSnapshot,
} from '@/core/profitability';
import { HOSTING_PROVIDERS } from '@/data/hosting-providers';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  GLOBAL_PARAMS_EVENT,
  readStoredGlobalParams,
  type GlobalParamsPayload,
} from './GlobalParamBar';

interface CalculatorProps {
  settings: AppSettings;
  initialMiner?: Miner;
  oracleSnapshot?: LiveOracleSnapshot | null;
}

const Calculator: React.FC<CalculatorProps> = ({
  settings,
  initialMiner,
  oracleSnapshot = null,
}) => {
  usePageTitle('Mining Calculator');
  const t = (key: string) => getTranslation(settings.language, 'calculator', key);
  const [elecCost, setElecCost] = useState(settings.electricityCost);
  const [homeElecBaseline, setHomeElecBaseline] = useState(settings.electricityCost);
  const [selectedHostId, setSelectedHostId] = useState<string>('custom');
  const [activeCurrency, setActiveCurrency] = useState<Currency>(settings.currency);
  const [hardwareCost, setHardwareCost] = useState(initialMiner ? initialMiner.price : 0);
  const [hashrate, setHashrate] = useState(initialMiner ? initialMiner.hashrate : 100);
  const [power, setPower] = useState(initialMiner ? initialMiner.power : 3000);
  const [poolFee, setPoolFee] = useState(settings.poolFee ?? DEFAULT_POOL_FEE_PCT); // %
  const [ltcOnlyMode, setLtcOnlyMode] = useState(false);

  const fxRate =
    activeCurrency === 'USD'
      ? 1
      : oracleSnapshot?.fxRates?.[activeCurrency] ?? null;
  const currencyRate = fxRate ?? 1;

  const compatibleHosts = useMemo(() => {
    const cooling = initialMiner?.cooling;
    if (!cooling) return HOSTING_PROVIDERS.slice(0, 3);
    return HOSTING_PROVIDERS.filter(
      (h) => !h.acceptedCooling || h.acceptedCooling.includes(cooling)
    ).slice(0, 3);
  }, [initialMiner]);

  useEffect(() => {
    if (initialMiner) {
      setHardwareCost(initialMiner.price);
      setHashrate(initialMiner.hashrate);
      setPower(initialMiner.power);
    }
    const stored = readStoredGlobalParams(settings.electricityCost, settings.currency);
    setElecCost(stored.electricityCost);
    setHomeElecBaseline(stored.electricityCost);
    setActiveCurrency(stored.currency);
  }, [initialMiner, settings.electricityCost, settings.currency]);

  useEffect(() => {
    const handleGlobalParamChange = (evt: Event) => {
      const customEvt = evt as CustomEvent<GlobalParamsPayload>;
      if (customEvt.detail) {
        setElecCost(customEvt.detail.electricityCost);
        setHomeElecBaseline(customEvt.detail.electricityCost);
        setSelectedHostId('custom');
        setActiveCurrency(customEvt.detail.currency);
      }
    };
    window.addEventListener(GLOBAL_PARAMS_EVENT, handleGlobalParamChange);
    return () => window.removeEventListener(GLOBAL_PARAMS_EVENT, handleGlobalParamChange);
  }, []);

  const uiLang: 'de' | 'en' = settings.language === 'de' ? 'de' : 'en';
  const algo = initialMiner?.algorithm ?? 'SHA-256';
  const profitLaneEnabled = isAlgorithmProfitLaneEnabled(algo);
  const isScrypt = algo.toLowerCase() === 'scrypt';

  const hashrateUnit = initialMiner?.hashrateUnit ?? 'TH/s';
  const hashrateBase = toBaseHashrate(hashrate, hashrateUnit) ?? 0;
  const pueOverheadFactor =
    initialMiner?.cooling === 'Hydro'
      ? (initialMiner.cooling_infra_spec?.pue_overhead_factor ?? 0.05)
      : initialMiner?.cooling === 'Immersion'
      ? (initialMiner.cooling_infra_spec?.pue_overhead_factor ?? 0.03)
      : 0;

  const profitResult = calculateProfitability({
    algorithm: algo,
    hashrateBase,
    powerWatts: power,
    electricityPrice: { value: elecCost, currency: activeCurrency },
    poolFeePct: poolFee,
    pueOverheadFactor,
    hardwarePriceUsd: hardwareCost > 0 && fxRate !== null ? hardwareCost / fxRate : null,
    snapshot: oracleSnapshot,
    ltcOnlyMode,
  });

  const grossIncomeDay = profitResult.grossRevenuePerDay;
  const elecCostDay = profitResult.electricityCostPerDay;
  const netProfitDay = profitResult.netProfitPerDay;
  const netProfitMonth = netProfitDay !== null ? netProfitDay * 30 : null;
  const roiDays = profitResult.roiDays;

  // Compare with best compatible colocation rate using the same profitability core
  const bestHost = compatibleHosts[0] ?? HOSTING_PROVIDERS[0];
  const bestHostResult = calculateProfitability({
    algorithm: algo,
    hashrateBase,
    powerWatts: power,
    electricityPrice: { value: bestHost.pricePerKwh, currency: 'USD' },
    poolFeePct: poolFee,
    pueOverheadFactor,
    hardwarePriceUsd: null,
    snapshot: oracleSnapshot,
    ltcOnlyMode,
  });
  const hostingAdvantagePerMonth =
    bestHostResult.status === 'ok' &&
    bestHostResult.netProfitUsdPerDay !== null &&
    profitResult.netProfitUsdPerDay !== null &&
    fxRate !== null
      ? (bestHostResult.netProfitUsdPerDay - profitResult.netProfitUsdPerDay) * fxRate * 30
      : null;

  return (
    <div className="bg-[#111827] rounded-xl shadow-sm border border-slate-800/80 p-6 text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h3 className="text-xl font-bold text-slate-100 flex items-center gap-2">
          <span className="bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 px-2 py-1 rounded-md font-mono text-xs tracking-wider">
            PRO
          </span>
          {t('title')}
        </h3>

        {profitLaneEnabled && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono">
            <button
              type="button"
              onClick={() => {
                setSelectedHostId('custom');
                setElecCost(homeElecBaseline);
              }}
              className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer ${
                selectedHostId === 'custom'
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
                  : 'bg-[#0B0F17] text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              <Home size={12} />
              <span>{uiLang === 'de' ? 'Eigener Tarif' : 'Own Tariff'}</span>
            </button>
            {compatibleHosts.map((host) => {
              const rateInCurrency = Number((host.pricePerKwh * currencyRate).toFixed(3));
              return (
                <button
                  key={host.id}
                  type="button"
                  onClick={() => {
                    setSelectedHostId(host.id);
                    setElecCost(rateInCurrency);
                  }}
                  className={`px-2.5 py-1 rounded-lg border flex items-center gap-1.5 transition-colors cursor-pointer ${
                    selectedHostId === host.id
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40 font-semibold'
                      : 'bg-[#0B0F17] text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Server size={12} />
                  <span>
                    {host.name.split(' ')[0]} (${host.pricePerKwh.toFixed(3)})
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {!profitLaneEnabled ? (
        <div
          role="alert"
          className="rounded-lg border border-amber-500/40 bg-amber-950/30 p-4 text-sm text-amber-200"
        >
          {ALTCOIN_PROFIT_DISABLED_NOTICE[uiLang]}
        </div>
      ) : profitResult.status === 'unavailable' ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200 space-y-1"
        >
          <div className="font-bold">
            {uiLang === 'de' ? 'Daten nicht verfügbar' : 'Data unavailable'}
          </div>
          <p className="text-xs text-rose-200/80">
            {uiLang === 'de'
              ? 'Der Live-Orakel-Snapshot fehlt oder ist älter als 6 Stunden. Der Rechner ist sicherheitshalber deaktiviert.'
              : 'Live oracle snapshot is missing or older than 6 hours. Calculator is disabled for safety.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {profitResult.freshness === 'stale' && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs font-mono text-amber-200">
              {uiLang === 'de'
                ? 'Hinweis: Orakel-Daten veraltet (>30 Min.)'
                : 'Notice: Oracle data stale (>30 min)'}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {/* Inputs */}
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
                {t('elecCost')} ({activeCurrency}/kWh)
              </label>
              <input
                type="number"
                step="0.01"
                value={elecCost}
                onChange={(e) => setElecCost(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-slate-700/80 rounded-lg bg-slate-950 text-slate-100 font-mono tabular-nums focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
                {t('hardwareCost')} ({activeCurrency})
              </label>
              <input
                type="number"
                value={hardwareCost}
                onChange={(e) => setHardwareCost(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-slate-700/80 rounded-lg bg-slate-950 text-slate-100 font-mono tabular-nums focus:ring-emerald-500 focus:border-emerald-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
                  {t('hashrate')}
                </label>
                <input
                  type="number"
                  value={hashrate}
                  onChange={(e) => setHashrate(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-700/80 rounded-lg bg-slate-950 text-slate-100 font-mono tabular-nums focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
                  {t('power')}
                </label>
                <input
                  type="number"
                  value={power}
                  onChange={(e) => setPower(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-700/80 rounded-lg bg-slate-950 text-slate-100 font-mono tabular-nums focus:ring-emerald-500 focus:border-emerald-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
                {t('poolFee')}
              </label>
              <div className="flex items-center gap-4">
                <input
                  type="range"
                  min="0"
                  max="5"
                  step="0.1"
                  value={poolFee}
                  onChange={(e) => setPoolFee(parseFloat(e.target.value))}
                  className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-emerald-500"
                />
                <span className="text-slate-100 font-mono tabular-nums font-medium w-12 text-right">
                  {poolFee}%
                </span>
              </div>
            </div>
            {isScrypt && (
              <label className="flex items-center gap-2 text-xs text-slate-300 pt-2">
                <input
                  type="checkbox"
                  checked={ltcOnlyMode}
                  onChange={(e) => setLtcOnlyMode(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950 text-emerald-500 focus:ring-emerald-500"
                />
                <span>{LTC_ONLY_FALLBACK_LABEL[uiLang]}</span>
              </label>
            )}
          </div>

          {/* Outputs */}
          <div className="bg-[#0B0F17] rounded-xl border border-slate-800/90 p-6 space-y-4">
            <div className="flex justify-between items-center pb-4 border-b border-slate-800/80">
              <span className="text-slate-400 text-sm">{t('grossIncome')}</span>
              <span className="font-mono tabular-nums font-medium text-slate-100">
                {grossIncomeDay !== null ? formatCurrency(grossIncomeDay, activeCurrency) : '—'}
              </span>
            </div>
            <div className="flex justify-between items-center pb-4 border-b border-slate-800/80">
              <span className="text-slate-400 text-sm">{t('elecCostDaily')}</span>
              <span className="font-mono tabular-nums font-medium text-rose-400">
                {elecCostDay !== null ? `-${formatCurrency(elecCostDay, activeCurrency)}` : '—'}
              </span>
            </div>
            <div className="flex justify-between items-center pb-4 border-b border-slate-800/80">
              <span className="text-slate-400 text-sm">{t('netProfit')}</span>
              <span
                className={`font-mono tabular-nums font-bold text-lg ${
                  (netProfitDay ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {netProfitDay !== null ? formatCurrency(netProfitDay, activeCurrency) : '—'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-4">
              <div className="bg-[#111827] p-3 rounded-lg border border-slate-800/80">
                <p className="text-[11px] font-mono text-slate-400 uppercase">{t('monthlyProfit')}</p>
                <p
                  className={`font-mono tabular-nums font-bold mt-1 ${
                    (netProfitMonth ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {netProfitMonth !== null ? formatCurrency(netProfitMonth, activeCurrency) : '—'}
                </p>
              </div>
              <div className="bg-[#111827] p-3 rounded-lg border border-slate-800/80">
                <p className="text-[11px] font-mono text-slate-400 uppercase">{t('estRoi')}</p>
                <p className="font-mono tabular-nums font-bold text-slate-100 mt-1">
                  {hardwareCost <= 0
                    ? '—'
                    : roiDays === null
                    ? t('never')
                    : `${Math.ceil(roiDays)} ${t('days')}`}
                </p>
              </div>
            </div>

            {selectedHostId === 'custom' &&
              hostingAdvantagePerMonth !== null &&
              hostingAdvantagePerMonth > 5 && (
                <div className="rounded-lg border border-sky-500/30 bg-sky-950/20 p-3 text-xs font-mono flex items-center justify-between gap-2">
                  <span className="text-slate-300">
                    {uiLang === 'de'
                      ? `Colocation-Vorteil (${bestHost.name} @ $${bestHost.pricePerKwh}/kWh):`
                      : `Colocation Advantage (${bestHost.name} @ $${bestHost.pricePerKwh}/kWh):`}
                  </span>
                  <span className="text-sky-300 font-bold whitespace-nowrap">
                    +{formatCurrency(hostingAdvantagePerMonth, activeCurrency)} /{' '}
                    {uiLang === 'de' ? 'Monat' : 'mo'}
                  </span>
                </div>
              )}

            <p className="text-[11px] text-slate-400 pt-2">
              {ROI_STATIONARY_LABEL[uiLang]}
            </p>
          </div>
        </div>
        </div>
      )}
    </div>
  );
};

export default Calculator;
