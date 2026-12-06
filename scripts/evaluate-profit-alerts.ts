/**
 * Phase 1.8: F03 Oracle Profitability Alert Evaluator
 * Usage: npx tsx scripts/evaluate-profit-alerts.ts
 */
import {
  getAllCatalogMiners,
  getLatestOracleSnapshot,
  evaluateMinerSnapshotProfitability,
} from '../src/lib/catalog';

interface AlertRuleFixture {
  id: string;
  email: string;
  minerIds: string[];
  electricityRateUsd: number;
  poolFeePct: number;
  triggerType: 'daily_net_profit_gte' | 'roi_days_lte' | 'turn_profitable';
  thresholdValue: number;
  lang: 'de' | 'en';
}

const SAMPLE_ALERT_RULES: AlertRuleFixture[] = [
  {
    id: 'sample-alert-01',
    email: 'investor@example.com',
    minerIds: ['bitmain-antminer-s21-pro-234th'],
    electricityRateUsd: 0.06,
    poolFeePct: 1.5,
    triggerType: 'daily_net_profit_gte',
    thresholdValue: 5.0,
    lang: 'de',
  },
  {
    id: 'sample-alert-02',
    email: 'scrypt-fleet@example.com',
    minerIds: ['bitmain-antminer-l9-17gh'],
    electricityRateUsd: 0.08,
    poolFeePct: 1.5,
    triggerType: 'turn_profitable',
    thresholdValue: 0,
    lang: 'en',
  },
];

async function runAlertEvaluator() {
  const [catalog, snapshot] = await Promise.all([
    getAllCatalogMiners(),
    getLatestOracleSnapshot(),
  ]);
  const hasResendKey = Boolean(process.env.RESEND_API_KEY);

  console.log('=== F03 PROFITABILITY ALERT EVALUATOR ===');
  console.log(`Mode: ${hasResendKey ? 'LIVE_EMAIL_DISPATCH' : 'DRY_RUN_SIMULATION (No RESEND_API_KEY)'}`);

  for (const rule of SAMPLE_ALERT_RULES) {
    for (const minerId of rule.minerIds) {
      const miner = catalog.find((m) => m.id === minerId || m.model_slug === minerId);
      if (!miner) continue;

      const result = evaluateMinerSnapshotProfitability(
        miner,
        snapshot,
        rule.electricityRateUsd,
        'USD',
        rule.poolFeePct
      );

      const netUsd = result.netProfitUsdPerDay ?? 0;
      const roiDays = result.roiDays !== null ? Math.ceil(result.roiDays) : Infinity;

      const triggered =
        result.status === 'ok' &&
        ((rule.triggerType === 'daily_net_profit_gte' && netUsd >= rule.thresholdValue) ||
          (rule.triggerType === 'roi_days_lte' && Number.isFinite(roiDays) && roiDays <= rule.thresholdValue) ||
          (rule.triggerType === 'turn_profitable' && netUsd > 0));

      console.log(
        `[${triggered ? 'TRIGGERED' : 'WAITING'}] Rule ${rule.id} (${rule.email}) -> ${miner.name} @ $${
          rule.electricityRateUsd
        }/kWh: Net=${result.status === 'ok' ? `$${netUsd.toFixed(2)}/d` : 'N/A'}, ROI=${
          Number.isFinite(roiDays) ? `${roiDays}d` : '—'
        } (Snapshot: ${snapshot?.snapshotId ?? 'none'})`
      );
    }
  }
}

runAlertEvaluator().catch((err) => {
  console.error(err);
  process.exit(1);
});
