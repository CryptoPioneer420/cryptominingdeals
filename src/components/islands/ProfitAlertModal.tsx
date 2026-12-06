import React, { useState, useEffect } from 'react';
import { Bell, CheckCircle2, Mail, Trash2, X, Zap } from 'lucide-react';
import type { Miner } from '@/types';
import { DEFAULT_ELECTRICITY_COST_USD } from '@/core/profitability';

export type ProfitAlertTriggerType =
  | 'daily_net_profit_gte'
  | 'roi_days_lte'
  | 'turn_profitable';

export interface SavedProfitAlert {
  id: string;
  email: string;
  minerIds: string[];
  minerNames: string[];
  electricityRateUsd: number;
  triggerType: ProfitAlertTriggerType;
  thresholdValue: number;
  createdAtIso: string;
  currentlyMet?: boolean;
  currentNetUsdPerDay?: number;
}

const ALERT_STORAGE_KEY = 'cmd_profit_alerts_v2';

export interface ProfitAlertModalProps {
  lang?: 'de' | 'en';
  initialMiner?: {
    id: string;
    name: string;
    algorithm?: string;
    defaultDailyNetUsd?: number;
  };
  catalogMiners?: Miner[];
  defaultElectricityUsd?: number;
  inlineMode?: boolean;
  buttonClassName?: string;
}

const ProfitAlertModal: React.FC<ProfitAlertModalProps> = ({
  lang = 'de',
  initialMiner,
  catalogMiners = [],
  defaultElectricityUsd = DEFAULT_ELECTRICITY_COST_USD,
  inlineMode = false,
  buttonClassName,
}) => {
  const isDe = lang === 'de';
  const [isOpen, setIsOpen] = useState(inlineMode);
  const [email, setEmail] = useState('');
  const [electricityRateUsd, setElectricityRateUsd] = useState<number>(defaultElectricityUsd);
  const [triggerType, setTriggerType] = useState<ProfitAlertTriggerType>('daily_net_profit_gte');
  const [thresholdValue, setThresholdValue] = useState<number>(
    initialMiner?.defaultDailyNetUsd && initialMiner.defaultDailyNetUsd > 0
      ? Number((initialMiner.defaultDailyNetUsd * 1.15).toFixed(2))
      : 10
  );
  const [selectedMinerIds, setSelectedMinerIds] = useState<string[]>(
    initialMiner ? [initialMiner.id] : ['bitmain-antminer-s21-pro-234th']
  );
  const [minerSearch, setMinerSearch] = useState('');
  const [savedAlerts, setSavedAlerts] = useState<SavedProfitAlert[]>([]);
  const [latestCreatedAlert, setLatestCreatedAlert] = useState<SavedProfitAlert | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(ALERT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedProfitAlert[];
        if (Array.isArray(parsed)) {
          setSavedAlerts(parsed);
        }
      }
    } catch (err) {
      console.error('[ProfitAlertModal] Failed reading alerts from localStorage:', err);
    }
  }, []);

  useEffect(() => {
    if (initialMiner && !selectedMinerIds.includes(initialMiner.id)) {
      setSelectedMinerIds([initialMiner.id]);
    }
  }, [initialMiner]);

  const toggleMinerSelection = (id: string) => {
    setSelectedMinerIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((item) => item !== id)
          : prev
        : [...prev, id]
    );
  };

  const resolveMinerName = (id: string): string => {
    if (initialMiner && initialMiner.id === id) return initialMiner.name;
    const found = catalogMiners.find((m) => m.id === id);
    return found ? found.name : id;
  };

  const handleDeleteAlert = (id: string) => {
    const next = savedAlerts.filter((a) => a.id !== id);
    setSavedAlerts(next);
    try {
      window.localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      console.error('[ProfitAlertModal] Failed updating alerts in localStorage after delete:', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || selectedMinerIds.length === 0) return;
    setSubmitting(true);

    let conditionCurrentlyMet = false;
    let currentNetUsdPerDay: number | undefined = initialMiner?.defaultDailyNetUsd;

    try {
      const res = await fetch('/api/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          minerIds: selectedMinerIds,
          electricityRateUsd,
          poolFeePct: 1.5,
          triggerType,
          thresholdValue: triggerType === 'turn_profitable' ? 0 : thresholdValue,
          currency: 'USD',
          lang,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.evaluations) && data.evaluations.length > 0) {
          conditionCurrentlyMet = data.evaluations.some(
            (ev: { conditionCurrentlyMet?: boolean }) => ev.conditionCurrentlyMet
          );
          currentNetUsdPerDay = data.evaluations[0].currentNetUsdPerDay;
        }
      }
    } catch (err) {
      console.error('[ProfitAlertModal] Failed calling /api/alerts, using local fallback:', err);
    }

    const newAlert: SavedProfitAlert = {
      id: `alert-${Date.now()}`,
      email: email.trim(),
      minerIds: selectedMinerIds,
      minerNames: selectedMinerIds.map(resolveMinerName),
      electricityRateUsd,
      triggerType,
      thresholdValue: triggerType === 'turn_profitable' ? 0 : thresholdValue,
      createdAtIso: new Date().toISOString().slice(0, 16).replace('T', ' '),
      currentlyMet: conditionCurrentlyMet,
      currentNetUsdPerDay,
    };

    const next = [newAlert, ...savedAlerts];
    setSavedAlerts(next);
    setLatestCreatedAlert(newAlert);
    setSubmitting(false);

    try {
      window.localStorage.setItem(ALERT_STORAGE_KEY, JSON.stringify(next));
    } catch (err) {
      console.error('[ProfitAlertModal] Failed saving alert to localStorage:', err);
    }
  };

  const filteredPickerMiners = catalogMiners
    .filter((m) => {
      if (!minerSearch.trim()) return true;
      const q = minerSearch.toLowerCase();
      return m.name.toLowerCase().includes(q) || m.manufacturer.toLowerCase().includes(q);
    })
    .slice(0, 12);

  const renderFormContent = () => (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. Selected Hardware / Multi-Miner Picker */}
        <div className="space-y-2">
          <label className="block text-xs font-mono uppercase tracking-wider text-slate-300 font-semibold">
            {isDe ? '1. Überwachte ASIC-Maschine(n)' : '1. Monitored ASIC Machine(s)'}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {selectedMinerIds.map((id) => (
              <span
                key={id}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 text-xs font-mono"
              >
                <span>{resolveMinerName(id)}</span>
                {selectedMinerIds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => toggleMinerSelection(id)}
                    className="text-emerald-400 hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </span>
            ))}
          </div>

          {catalogMiners.length > 0 && (
            <div className="pt-2 space-y-2">
              <input
                type="text"
                value={minerSearch}
                onChange={(e) => setMinerSearch(e.target.value)}
                placeholder={
                  isDe
                    ? 'Weitere Maschine zum Alarm hinzufügen (z. B. S21 Pro, L9)...'
                    : 'Add another machine to this alert (e.g. S21 Pro, L9)...'
                }
                className="w-full px-3 py-1.5 rounded-lg border border-slate-800 bg-[#0B0F17] text-xs font-mono text-slate-200 placeholder-slate-500"
              />
              {minerSearch.trim().length > 0 && (
                <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto p-2 rounded-lg bg-[#0B0F17] border border-slate-800">
                  {filteredPickerMiners.map((m) => {
                    const active = selectedMinerIds.includes(m.id);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => toggleMinerSelection(m.id)}
                        className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* 2. Electricity Cost & Trigger Condition */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
              {isDe ? 'Dein Strompreis ($/kWh)' : 'Your Power Rate ($/kWh)'}
            </label>
            <input
              type="number"
              step="0.005"
              min="0"
              max="1"
              required
              value={electricityRateUsd}
              onChange={(e) => setElectricityRateUsd(Number.parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 font-mono text-sm tabular-nums"
            />
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
              {isDe ? 'Alarm-Bedingung (Trigger)' : 'Alert Trigger Rule'}
            </label>
            <select
              value={triggerType}
              onChange={(e) => setTriggerType(e.target.value as ProfitAlertTriggerType)}
              className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 font-mono text-xs"
            >
              <option value="daily_net_profit_gte">
                {isDe ? 'Netto-Profit ≥ X $/Tag' : 'Daily Net Profit ≥ $X/day'}
              </option>
              <option value="roi_days_lte">
                {isDe ? 'Amortisation (ROI) ≤ X Tage' : 'Payback (ROI) ≤ X Days'}
              </option>
              <option value="turn_profitable">
                {isDe ? 'Break-Even erreicht (> $0/Tag)' : 'Turns Profitable (> $0/day)'}
              </option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
              {triggerType === 'daily_net_profit_gte'
                ? isDe
                  ? 'Ziel Netto-Profit ($/Tag)'
                  : 'Target Net Profit ($/day)'
                : triggerType === 'roi_days_lte'
                ? isDe
                  ? 'Max. ROI-Dauer (Tage)'
                  : 'Max. ROI Payback (Days)'
                : isDe
                ? 'Schwellenwert'
                : 'Threshold'}
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              disabled={triggerType === 'turn_profitable'}
              value={triggerType === 'turn_profitable' ? 0 : thresholdValue}
              onChange={(e) => setThresholdValue(Number.parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-2 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 font-mono text-sm tabular-nums disabled:opacity-50"
            />
          </div>
        </div>

        {/* 3. Email & Submit */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end pt-1">
          <div className="sm:col-span-8">
            <label className="block text-xs font-mono uppercase tracking-wider text-slate-400 mb-1">
              {isDe
                ? 'E-Mail-Adresse für Profitabilitäts-Alarm *'
                : 'Email Address for Profitability Alert *'}
            </label>
            <div className="relative">
              <Mail
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
              />
              <input
                type="email"
                required
                placeholder={isDe ? 'deine.mail@beispiel.de' : 'your.email@domain.com'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-700 bg-[#0B0F17] text-slate-100 font-mono text-sm"
              />
            </div>
          </div>

          <div className="sm:col-span-4">
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-mono text-xs font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Bell size={15} />
              <span>
                {submitting
                  ? isDe
                    ? 'Speichere...'
                    : 'Saving...'
                  : isDe
                  ? 'Profit-Alarm aktivieren'
                  : 'Activate Profit Alert'}
              </span>
            </button>
          </div>
        </div>

        <p className="text-[11px] font-mono text-slate-400">
          {isDe
            ? 'Prüfung bei jedem F03-Orakel-Snapshot (max. 1 Benachrichtigung pro 24h Cooldown · 1-Klick-Abmeldung in jeder E-Mail).'
            : 'Evaluated on every F03 oracle snapshot (max. 1 notification per 24h cooldown · 1-click unsubscribe in every email).'}
        </p>
      </form>

      {/* Instant Confirmation & Simulated Notification Email Preview */}
      {latestCreatedAlert && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/20 p-4 space-y-3 text-xs font-mono">
          <div className="flex items-center justify-between text-emerald-300 font-bold">
            <span className="flex items-center gap-2">
              <CheckCircle2 size={16} />
              {isDe
                ? `Profit-Alarm gespeichert für ${latestCreatedAlert.email}`
                : `Profit Alert saved for ${latestCreatedAlert.email}`}
            </span>
            <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-500/30 text-[10px]">
              {latestCreatedAlert.currentlyMet
                ? isDe
                  ? 'Zielwert aktuell bereits erreicht!'
                  : 'Target currently met!'
                : isDe
                ? 'Überwachung aktiv (Wartet auf Trigger)'
                : 'Monitoring active (Waiting for trigger)'}
            </span>
          </div>

          <div className="rounded-lg bg-[#0B0F17] border border-slate-800 p-3.5 space-y-1.5 text-slate-300">
            <div className="text-[10px] uppercase tracking-wider text-slate-500">
              {isDe ? 'Vorschau der E-Mail-Benachrichtigung:' : 'Email Notification Preview:'}
            </div>
            <div className="text-slate-100 font-bold">
              {isDe
                ? `🔔 [CryptoMiningDeals] Profit-Ziel erreicht: ${latestCreatedAlert.minerNames.join(', ')}`
                : `🔔 [CryptoMiningDeals] Profit Target Reached: ${latestCreatedAlert.minerNames.join(', ')}`}
            </div>
            <p className="text-slate-400 font-sans text-xs leading-relaxed">
              {isDe
                ? `Guten Tag, bei deinem hinterlegten Strompreis von $${latestCreatedAlert.electricityRateUsd.toFixed(
                    3
                  )}/kWh hat ${latestCreatedAlert.minerNames.join(', ')} deinen eingestellten Schwellenwert (${
                    latestCreatedAlert.triggerType === 'daily_net_profit_gte'
                      ? `≥ $${latestCreatedAlert.thresholdValue.toFixed(2)} Netto/Tag`
                      : latestCreatedAlert.triggerType === 'roi_days_lte'
                      ? `ROI ≤ ${latestCreatedAlert.thresholdValue} Tage`
                      : 'Break-Even > $0/Tag'
                  }) im aktuellen F03-Orakel-Snapshot erreicht.`
                : `Hello, at your configured power rate of $${latestCreatedAlert.electricityRateUsd.toFixed(
                    3
                  )}/kWh, ${latestCreatedAlert.minerNames.join(', ')} has reached your target threshold (${
                    latestCreatedAlert.triggerType === 'daily_net_profit_gte'
                      ? `≥ $${latestCreatedAlert.thresholdValue.toFixed(2)} net/day`
                      : latestCreatedAlert.triggerType === 'roi_days_lte'
                      ? `ROI ≤ ${latestCreatedAlert.thresholdValue} days`
                      : 'Break-Even > $0/day'
                  }) in the latest F03 oracle snapshot.`}
            </p>
          </div>
        </div>
      )}

      {/* Active Alerts List */}
      {savedAlerts.length > 0 && (
        <div className="pt-3 border-t border-slate-800/80 space-y-2">
          <div className="text-xs font-mono uppercase tracking-wider text-slate-400 font-semibold">
            {isDe
              ? `Deine aktiven Profit-Alarme (${savedAlerts.length})`
              : `Your Active Profit Alerts (${savedAlerts.length})`}
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {savedAlerts.map((al) => (
              <div
                key={al.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-xs font-mono"
              >
                <div className="space-y-0.5">
                  <div className="text-slate-200 font-semibold">
                    {al.minerNames.join(', ')}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {al.email} · @ ${al.electricityRateUsd}/kWh ·{' '}
                    <span className="text-emerald-400">
                      {al.triggerType === 'daily_net_profit_gte'
                        ? `Net ≥ $${al.thresholdValue}/d`
                        : al.triggerType === 'roi_days_lte'
                        ? `ROI ≤ ${al.thresholdValue}d`
                        : 'Break-Even > $0'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteAlert(al.id)}
                  className="p-1.5 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                  title={isDe ? 'Alarm löschen' : 'Delete alert'}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  if (inlineMode) {
    return (
      <div className="bg-[#111827] border border-slate-800/90 rounded-2xl p-6 lg:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-4">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-mono font-semibold mb-1.5">
              <Zap size={12} />
              <span>{isDe ? 'F03 Profit-Trigger & E-Mail-Watchdog' : 'F03 Profit Trigger & Email Watchdog'}</span>
            </span>
            <h2 className="text-xl font-bold text-slate-100">
              {isDe
                ? 'Automatischer Profitabilitäts- & Break-Even-Alarm per E-Mail'
                : 'Automated Profitability & Break-Even Email Alert'}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              {isDe
                ? 'Lass dich automatisch benachrichtigen, sobald deine Wunsch-Maschinen bei deinem Stromtarif dein Gewinn- oder ROI-Ziel erreichen.'
                : 'Get notified automatically as soon as your selected machines reach your target daily profit or ROI at your electricity rate.'}
            </p>
          </div>
        </div>
        {renderFormContent()}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className={
          buttonClassName ??
          'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 text-amber-300 text-xs font-mono font-semibold transition-colors cursor-pointer'
        }
      >
        <Bell size={13} />
        <span>{isDe ? 'Profit-Alarm per Mail' : 'Set Profit Alert'}</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="bg-[#111827] border border-slate-700 rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4 border-b border-slate-800 pb-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[11px] font-mono font-semibold mb-1">
                  <Bell size={12} />
                  <span>{isDe ? 'F03 E-Mail-Alarm' : 'F03 Email Alert'}</span>
                </span>
                <h3 className="text-lg font-bold text-slate-100">
                  {isDe
                    ? `Profitabilitäts-Alarm: ${initialMiner?.name ?? 'ASIC Miner'}`
                    : `Profitability Alert: ${initialMiner?.name ?? 'ASIC Miner'}`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {renderFormContent()}
          </div>
        </div>
      )}
    </>
  );
};

export default ProfitAlertModal;
