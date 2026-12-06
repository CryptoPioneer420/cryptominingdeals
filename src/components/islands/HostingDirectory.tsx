import React, { useState, useMemo } from 'react';
import { AppSettings, CoolingType } from '@/types';
import { HOSTING_PROVIDERS } from '@/data';
import { MapPin, Shield, Check, Globe, Server, Cpu, ArrowUpRight } from 'lucide-react';
import { formatCurrency } from '@/utils';
import { useCashback } from '@/context/CashbackContext';
import { usePageTitle } from '@/hooks/usePageTitle';

interface HostingDirectoryProps {
  settings: AppSettings;
}

const HostingDirectory: React.FC<HostingDirectoryProps> = ({ settings }) => {
  const isDe = settings.language === 'de';
  usePageTitle(isDe ? 'ASIC Hosting & Colocation Vergleich' : 'ASIC Hosting & Colocation Directory');
  const { handleOutboundClick } = useCashback();

  const [searchQuery, setSearchQuery] = useState('');
  const [coolingFilter, setCoolingFilter] = useState<'all' | CoolingType>('all');
  const [moqFilter, setMoqFilter] = useState<'all' | 'single' | 'small' | 'enterprise'>('all');

  const filteredProviders = useMemo(() => {
    return HOSTING_PROVIDERS.filter((p) => {
      const matchesSearch =
        !searchQuery ||
        p.location.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.acceptedModels ?? []).some((m) => m.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesCooling =
        coolingFilter === 'all' || (p.acceptedCooling ?? ['Air']).includes(coolingFilter);

      const matchesMoq =
        moqFilter === 'all'
          ? true
          : moqFilter === 'single'
          ? p.minUnits === 1
          : moqFilter === 'small'
          ? p.minUnits <= 5
          : p.minUnits >= 10;

      return matchesSearch && matchesCooling && matchesMoq;
    });
  }, [searchQuery, coolingFilter, moqFilter]);

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header Banner */}
      <div className="bg-[#111827] border border-slate-800/90 rounded-2xl p-6 lg:p-8">
        <div className="max-w-3xl space-y-2">
          <span className="text-xs font-mono uppercase tracking-wider text-emerald-400">
            {isDe
              ? 'Globaler Colocation- & Infrastruktur-Index'
              : 'Global Colocation & Infrastructure Index'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-100">
            {isDe
              ? 'Geprüfte ASIC-Hosting-Anbieter & Geräte-Kompatibilität'
              : 'Audited ASIC Hosting Facilities & Hardware Compatibility'}
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            {isDe
              ? 'Vergleiche weltweite Mining-Farmen nach All-In-Strompreis ($/kWh), Mindestabnahme (MOQ ab 1 Gerät), unterstützter Kühlung (Air, Hydro 3U, Immersion) und akzeptierten ASIC-Baureihen.'
              : 'Compare global mining facilities by all-in power rate ($/kWh), minimum order quantity (MOQ from 1 unit), supported cooling infrastructure (Air, Hydro 3U, Immersion), and accepted ASIC series.'}
          </p>
        </div>

        {/* Key Overview KPIs */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 pt-6 border-t border-slate-800/80 font-mono">
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
            <span className="text-[11px] text-slate-400 uppercase block">
              {isDe ? 'Strompreis ab' : 'Power Rates From'}
            </span>
            <span className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5 block">
              $0.048 / kWh
            </span>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
            <span className="text-[11px] text-slate-400 uppercase block">
              {isDe ? 'Mindeststückzahl' : 'Minimum Order (MOQ)'}
            </span>
            <span className="text-lg font-bold text-slate-100 tabular-nums mt-0.5 block">
              {isDe ? 'Ab 1 Gerät' : 'From 1 Unit'}
            </span>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
            <span className="text-[11px] text-slate-400 uppercase block">
              {isDe ? 'Kühlungs-Support' : 'Cooling Support'}
            </span>
            <span className="text-sm font-bold text-sky-300 mt-1 block">
              Air · Hydro 3U · Immersion
            </span>
          </div>
          <div className="bg-[#0B0F17] border border-slate-800 rounded-xl p-3.5">
            <span className="text-[11px] text-slate-400 uppercase block">
              {isDe ? 'Standard Uptime SLA' : 'Typical Uptime SLA'}
            </span>
            <span className="text-lg font-bold text-amber-300 tabular-nums mt-0.5 block">
              97.5% – 99.0%
            </span>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-[#111827] border border-slate-800/90 rounded-xl p-4 flex flex-col lg:flex-row gap-4 items-stretch lg:items-center justify-between">
        <div className="relative flex-1">
          <MapPin
            className="absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400"
            size={17}
          />
          <input
            type="text"
            placeholder={
              isDe
                ? 'Nach Standort, Anbieter oder Miner-Modell suchen (z. B. S21 Hyd, L9, USA)...'
                : 'Search by location, provider, or miner model (e.g. S21 Hyd, L9, USA)...'
            }
            className="w-full pl-9 pr-4 py-2 border border-slate-700/80 rounded-lg bg-[#0B0F17] text-slate-100 text-sm placeholder-slate-500 focus:ring-2 focus:ring-emerald-500"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="text-slate-400 mr-1">{isDe ? 'Kühlung:' : 'Cooling:'}</span>
          {(['all', 'Air', 'Hydro', 'Immersion'] as const).map((cool) => (
            <button
              key={cool}
              type="button"
              onClick={() => setCoolingFilter(cool)}
              className={`px-3 py-1.5 rounded-lg border transition-colors ${
                coolingFilter === cool
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 font-semibold'
                  : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {cool === 'all' ? (isDe ? 'Alle' : 'All') : cool}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
          <span className="text-slate-400 mr-1">MOQ:</span>
          {[
            { id: 'all', labelDe: 'Alle', labelEn: 'All' },
            { id: 'single', labelDe: 'Ab 1 Gerät', labelEn: '1 Unit' },
            { id: 'small', labelDe: '≤ 5 Geräte', labelEn: '≤ 5 Units' },
            { id: 'enterprise', labelDe: '10+ Enterprise', labelEn: '10+ Enterprise' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setMoqFilter(btn.id as typeof moqFilter)}
              className={`px-3 py-1.5 rounded-lg border transition-colors ${
                moqFilter === btn.id
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-semibold'
                  : 'bg-[#0B0F17] text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {isDe ? btn.labelDe : btn.labelEn}
            </button>
          ))}
        </div>
      </div>

      {/* Hosting Provider Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {filteredProviders.map((provider) => (
          <div
            key={provider.id}
            className="bg-[#111827] rounded-2xl border border-slate-800/90 p-6 flex flex-col justify-between hover:border-emerald-500/50 transition-colors space-y-5"
          >
            <div className="space-y-4">
              {/* Top Row: Name, Location, Rate */}
              <div className="flex justify-between items-start gap-4 border-b border-slate-800/80 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-slate-100">{provider.name}</h2>
                    <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {isDe ? 'Dokumentiert' : 'Documented'}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-slate-400 text-xs font-mono mt-1">
                    <Globe size={13} className="text-emerald-400" />
                    <span>{provider.location}</span>
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums">
                  <div className="text-2xl font-bold text-emerald-400">
                    {formatCurrency(provider.pricePerKwh, 'USD')}
                    <span className="text-xs text-slate-400 font-normal">/kWh</span>
                  </div>
                  <div className="text-[11px] text-slate-300 bg-[#0B0F17] border border-slate-800 px-2 py-0.5 rounded inline-block mt-1">
                    {provider.greenEnergy
                      ? isDe
                        ? 'Erneuerbar / Hydro / Gas'
                        : 'Renewable / Hydro / Flare'
                      : isDe
                      ? 'Industrie-Strommix'
                      : 'Industrial Grid Mix'}
                  </div>
                </div>
              </div>

              {/* Key Contract Terms Grid */}
              <div className="grid grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
                <div className="bg-[#0B0F17] border border-slate-800/80 rounded-lg p-2.5">
                  <span className="text-slate-500 block">
                    {isDe ? 'Mindestmenge (MOQ)' : 'Min. Order (MOQ)'}
                  </span>
                  <strong className="text-slate-100 text-sm">
                    {isDe ? `Ab ${provider.minUnits} Gerät(en)` : `Min. ${provider.minUnits} Unit(s)`}
                  </strong>
                </div>
                <div className="bg-[#0B0F17] border border-slate-800/80 rounded-lg p-2.5">
                  <span className="text-slate-500 block">Uptime SLA</span>
                  <strong className="text-emerald-400 text-sm">
                    {provider.uptimeSlaPct ? `${provider.uptimeSlaPct}%` : '98.0%'}
                  </strong>
                </div>
                <div className="bg-[#0B0F17] border border-slate-800/80 rounded-lg p-2.5">
                  <span className="text-slate-500 block">
                    {isDe ? 'Laufzeit / Setup' : 'Term / Setup'}
                  </span>
                  <strong className="text-slate-200 text-sm">
                    {provider.contractTermMonths ?? 12}M · ${provider.setupFeeUsd ?? 0}
                  </strong>
                </div>
              </div>

              {/* Accepted Cooling & Hardware Series */}
              <div className="bg-[#0B0F17] border border-slate-800/90 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Cpu size={14} className="text-emerald-400" />
                    {isDe ? 'Akzeptierte Geräte & Kühlung' : 'Accepted Hardware & Cooling'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(provider.acceptedCooling ?? ['Air']).map((cool) => (
                      <span
                        key={cool}
                        className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                          cool === 'Hydro'
                            ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
                            : cool === 'Immersion'
                            ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                            : 'bg-slate-800 text-slate-200 border-slate-700'
                        }`}
                      >
                        {cool}
                      </span>
                    ))}
                  </div>
                </div>

                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-mono text-slate-300">
                  {(provider.acceptedModels ?? []).map((modelName) => (
                    <li key={modelName} className="flex items-center gap-1.5">
                      <Check size={12} className="text-emerald-400 flex-shrink-0" />
                      <span className="truncate">{modelName}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Security & Facility Features */}
              <div className="space-y-2">
                <div className="flex items-center gap-2 text-xs text-slate-300">
                  <Shield size={14} className="text-emerald-400 flex-shrink-0" />
                  <span>{provider.security}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {provider.features.map((feat, idx) => (
                    <span
                      key={idx}
                      className="text-[11px] font-mono bg-slate-900 border border-slate-800 text-slate-300 px-2.5 py-1 rounded-md flex items-center gap-1"
                    >
                      <Server size={11} className="text-slate-400" /> {feat}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-4">
              <span className="text-[11px] font-mono text-slate-400">
                {isDe
                  ? 'Direktanfrage beim Betreiber (ohne Zwischenhändler)'
                  : 'Direct facility inquiry (no middleman markup)'}
              </span>
              <a
                href={provider.website}
                target="_blank"
                rel="noopener noreferrer nofollow"
                onClick={(e) =>
                  handleOutboundClick(e, {
                    merchantId: provider.id,
                    merchantName: provider.name,
                    targetUrl: provider.website,
                  })
                }
                className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-mono font-semibold px-4 py-2.5 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>{isDe ? 'Anbieter öffnen' : 'Visit Facility'}</span>
                <ArrowUpRight size={14} />
              </a>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default HostingDirectory;
