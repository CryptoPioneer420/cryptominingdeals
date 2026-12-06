import type { APIRoute } from 'astro';
import { z } from 'zod';
import {
  getAllCatalogMiners,
  getLatestOracleSnapshot,
  evaluateMinerSnapshotProfitability,
} from '@/lib/catalog';
import { reportError } from '@/lib/error-reporting';

const AlertSubscriptionSchema = z.object({
  email: z.string().email(),
  minerIds: z.array(z.string().min(1)).min(1).max(20),
  electricityRateUsd: z.number().min(0).max(2),
  poolFeePct: z.number().min(0).max(25).default(1.5),
  triggerType: z.enum(['daily_net_profit_gte', 'roi_days_lte', 'turn_profitable']),
  thresholdValue: z.number().min(0).max(100000),
  currency: z.enum(['USD', 'EUR', 'GBP', 'CNY']).default('USD'),
  lang: z.enum(['de', 'en']).default('de'),
});

export const POST: APIRoute = async ({ request, locals }) => {
  try {
    const rawBody = await request.json();
    const parsed = AlertSubscriptionSchema.safeParse(rawBody);

    if (!parsed.success) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: 'INVALID_ALERT_PAYLOAD',
          issues: parsed.error.issues,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const payload = parsed.data;
    const runtimeEnv = locals?.runtime?.env;
    const [allMiners, snapshot] = await Promise.all([
      getAllCatalogMiners(runtimeEnv),
      getLatestOracleSnapshot(runtimeEnv),
    ]);
    const selectedMiners = allMiners.filter((m) => payload.minerIds.includes(m.id));

    const evaluations = selectedMiners.map((miner) => {
      const result = evaluateMinerSnapshotProfitability(
        miner,
        snapshot,
        payload.electricityRateUsd,
        'USD',
        payload.poolFeePct
      );
      const calculable = result.status === 'ok';
      const currentNetUsd = result.netProfitUsdPerDay ?? 0;
      const currentRoiDays =
        result.roiDays !== null ? Math.ceil(result.roiDays) : null;

      let conditionCurrentlyMet = false;
      if (calculable) {
        if (payload.triggerType === 'daily_net_profit_gte') {
          conditionCurrentlyMet = currentNetUsd >= payload.thresholdValue;
        } else if (payload.triggerType === 'roi_days_lte') {
          conditionCurrentlyMet =
            currentRoiDays !== null && currentRoiDays <= payload.thresholdValue;
        } else if (payload.triggerType === 'turn_profitable') {
          conditionCurrentlyMet = currentNetUsd > 0;
        }
      }

      return {
        minerId: miner.id,
        minerName: miner.name,
        algorithm: miner.algorithm,
        calculable,
        status: result.status,
        currentNetUsdPerDay: calculable ? Number(currentNetUsd.toFixed(2)) : null,
        currentRoiDays,
        breakEvenElectricityUsd: result.breakEvenElectricityUsdPerKwh,
        conditionCurrentlyMet,
        snapshotId: snapshot?.snapshotId ?? null,
      };
    });

    return new Response(
      JSON.stringify({
        ok: true,
        mode: 'staging_local_verified',
        alertId: `alert-${Date.now()}`,
        createdAtIso: new Date().toISOString(),
        subscription: payload,
        evaluations,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    reportError(err instanceof Error ? err : new Error(String(err)), {
      source: 'POST /api/alerts',
    });
    return new Response(
      JSON.stringify({
        ok: false,
        error: 'ALERT_SERVER_ERROR',
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
