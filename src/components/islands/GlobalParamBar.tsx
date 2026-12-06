import React, { useState, useEffect } from 'react';
import type { Currency } from '@/types';
import { DEFAULT_ELECTRICITY_COST_USD } from '@/core/profitability';

export const GLOBAL_PARAMS_STORAGE_KEY = 'cmd_global_params_v2';
export const GLOBAL_PARAMS_EVENT = 'cmd:global-params-change';
export const THEME_STORAGE_KEY = 'cmd_theme_v2';

export interface GlobalParamsPayload {
  electricityCost: number;
  currency: Currency;
}

export interface GlobalParamBarProps {
  lang: 'en' | 'de';
  enUrl: string;
  deUrl: string;
  defaultElectricityCost?: number;
  defaultCurrency?: Currency;
}

export function readStoredGlobalParams(
  fallbackElec = DEFAULT_ELECTRICITY_COST_USD,
  fallbackCurrency: Currency = 'USD'
): GlobalParamsPayload {
  if (typeof window === 'undefined') {
    return { electricityCost: fallbackElec, currency: fallbackCurrency };
  }
  try {
    const raw = window.localStorage.getItem(GLOBAL_PARAMS_STORAGE_KEY);
    if (!raw) return { electricityCost: fallbackElec, currency: fallbackCurrency };
    const parsed = JSON.parse(raw) as Partial<GlobalParamsPayload>;
    const electricityCost =
      typeof parsed.electricityCost === 'number' &&
      Number.isFinite(parsed.electricityCost) &&
      parsed.electricityCost >= 0
        ? parsed.electricityCost
        : fallbackElec;
    const currency: Currency =
      parsed.currency === 'EUR' || parsed.currency === 'USD' ? parsed.currency : fallbackCurrency;
    return { electricityCost, currency };
  } catch (err) {
    console.error('[GlobalParamBar] Failed reading stored params from localStorage:', err);
    return { electricityCost: fallbackElec, currency: fallbackCurrency };
  }
}

const GlobalParamBar: React.FC<GlobalParamBarProps> = ({
  lang,
  enUrl,
  deUrl,
  defaultElectricityCost = DEFAULT_ELECTRICITY_COST_USD,
  defaultCurrency = 'USD',
}) => {
  const [electricityCost, setElectricityCost] = useState<number>(defaultElectricityCost);
  const [currency, setCurrency] = useState<Currency>(defaultCurrency);
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const stored = readStoredGlobalParams(defaultElectricityCost, defaultCurrency);
    setElectricityCost(stored.electricityCost);
    setCurrency(stored.currency);

    try {
      const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
      const isDark =
        savedTheme === 'dark' || document.documentElement.classList.contains('dark');
      setThemeMode(isDark ? 'dark' : 'light');
    } catch (err) {
      console.error('[GlobalParamBar] Failed reading theme from localStorage:', err);
    }
  }, [defaultElectricityCost, defaultCurrency]);

  const broadcastChange = (nextElec: number, nextCurrency: Currency) => {
    const payload: GlobalParamsPayload = {
      electricityCost: nextElec,
      currency: nextCurrency,
    };
    try {
      window.localStorage.setItem(GLOBAL_PARAMS_STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.error('[GlobalParamBar] Failed writing params to localStorage:', err);
    }
    window.dispatchEvent(
      new CustomEvent<GlobalParamsPayload>(GLOBAL_PARAMS_EVENT, { detail: payload })
    );
  };

  const handleElecChange = (rawVal: string) => {
    const parsed = Number.parseFloat(rawVal);
    const safeVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
    setElectricityCost(safeVal);
    broadcastChange(safeVal, currency);
  };

  const handleCurrencyToggle = (nextCurr: Currency) => {
    setCurrency(nextCurr);
    broadcastChange(electricityCost, nextCurr);
  };

  const toggleLightDark = () => {
    const nextMode = themeMode === 'light' ? 'dark' : 'light';
    setThemeMode(nextMode);
    if (nextMode === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextMode);
    } catch (err) {
      console.error('[GlobalParamBar] Failed saving theme to localStorage:', err);
    }
  };

  const langPrefix = lang === 'de' ? '/de' : '';

  return (
    <div
      data-testid="global-param-bar"
      className="flex flex-wrap items-center gap-2.5 text-xs font-mono"
    >
      {/* Power Parameter Box (Variant 3 Nordic Style) */}
      <label className="flex items-center border nordic-border rounded-lg bg-[#F6F8F7] dark:bg-[#0B1118] px-3 py-1.5 text-xs font-mono">
        <span className="text-[#64748B] dark:text-[#94A3B8] mr-1.5 uppercase">
          {lang === 'de' ? 'STROM:' : 'POWER:'}
        </span>
        <span className="text-slate-400">{currency === 'EUR' ? '€' : '$'}</span>
        <input
          type="number"
          step="0.005"
          min="0"
          max="2"
          aria-label={lang === 'de' ? 'Strompreis pro kWh' : 'Electricity rate per kWh'}
          value={electricityCost}
          onChange={(e) => handleElecChange(e.target.value)}
          className="w-14 bg-transparent text-[#0F172A] dark:text-[#F1F5F9] font-bold tabular-nums text-center focus:outline-none"
        />
        <span className="text-[#64748B] dark:text-[#94A3B8]">/kWh</span>
      </label>

      {/* Currency Switcher (USD / EUR) */}
      <div
        role="group"
        aria-label={lang === 'de' ? 'Währung' : 'Currency'}
        className="flex border nordic-border rounded-lg text-xs font-mono overflow-hidden"
      >
        {(['USD', 'EUR'] as Currency[]).map((curr) => (
          <button
            key={curr}
            type="button"
            onClick={() => handleCurrencyToggle(curr)}
            className={`px-2.5 py-1.5 transition-colors cursor-pointer ${
              currency === curr
                ? 'bg-white dark:bg-[#131C26] font-bold text-[#0F4C81] dark:text-[#38BDF8]'
                : 'bg-[#F6F8F7] dark:bg-[#0B1118] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-white'
            }`}
          >
            {curr}
          </button>
        ))}
      </div>

      {/* Tactile Light/Dark Toggle (Variant 3 Stitch Design) */}
      <button
        type="button"
        onClick={toggleLightDark}
        data-testid="theme-mode-toggle"
        className="flex items-center space-x-1.5 border nordic-border px-3 py-1.5 rounded-lg bg-[#F6F8F7] dark:bg-[#131C26] hover:border-[#0F4C81] dark:hover:border-[#38BDF8] transition-colors text-xs font-mono text-[#0F172A] dark:text-[#F1F5F9] cursor-pointer"
        title={lang === 'de' ? 'Light / Dark Mode umschalten' : 'Toggle Clean Light / Dark Theme'}
      >
        <span className="w-2 h-2 rounded-full bg-[#0F4C81] dark:bg-[#38BDF8]" />
        <span className="font-semibold uppercase">
          {themeMode === 'light' ? 'LIGHT' : 'DARK'}
        </span>
      </button>

      {/* Language Switcher (EN / DE) */}
      <div
        role="group"
        aria-label={lang === 'de' ? 'Sprache' : 'Language'}
        className="flex border nordic-border rounded-lg text-xs font-mono overflow-hidden"
      >
        <a
          href={enUrl}
          className={`px-2 py-1.5 transition-colors ${
            lang === 'en'
              ? 'bg-[#0F4C81] text-white font-bold'
              : 'bg-[#F6F8F7] dark:bg-[#0B1118] text-[#64748B] dark:text-[#94A3B8]'
          }`}
        >
          EN
        </a>
        <a
          href={deUrl}
          className={`px-2 py-1.5 transition-colors ${
            lang === 'de'
              ? 'bg-[#0F4C81] text-white font-bold'
              : 'bg-[#F6F8F7] dark:bg-[#0B1118] text-[#64748B] dark:text-[#94A3B8]'
          }`}
        >
          DE
        </a>
      </div>

      {/* Primary Header CTA (CapEx Optimizer) */}
      <a
        href={`${langPrefix}/investment-calculator`}
        className="hidden sm:inline-flex bg-[#0F4C81] hover:bg-[#0B3B66] text-white text-xs font-sans font-semibold px-3.5 py-1.5 rounded-lg transition-colors items-center gap-1.5 shadow-xs"
      >
        <span>{lang === 'de' ? 'ROI-Kalkulator' : 'ROI Portal'}</span>
        <span className="font-mono text-[10px]">↗</span>
      </a>
    </div>
  );
};

export default GlobalParamBar;
