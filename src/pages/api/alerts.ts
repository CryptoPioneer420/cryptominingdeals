import type { APIRoute } from 'astro';
import { z } from 'zod';
import { getCatalogMiners, evaluateMinerSnapshotProfitability } from '@/lib/catalog';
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

export const POST: APIRoute = async ({ request }) => {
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
    const allMiners = getCatalogMiners();
    const selectedMiners = allMiners.filter((m) => payload.minerIds.includes(m.id));

    const evaluations = selectedMiners.map((miner) => {
      const { profitability, provenance } = evaluateMinerSnapshotProfitability(
        miner,
        payload.electricityRateUsd,
        payload.poolFeePct / 100
      );
      const currentNetUsd = profitability.currentNetProfit ?? 0;
      const estHardwarePriceUsd = miner.price > 0 ? miner.price : 3200;
      const currentRoiDays = currentNetUsd > 0 ? Math.ceil(estHardwarePriceUsd / currentNetUsd) : null;

      let conditionCurrentlyMet = false;
      if (profitability.calculable) {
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
        calculable: profitability.calculable,
        currentNetUsdPerDay: Number(currentNetUsd.toFixed(2)),
        currentRoiDays,
        breakEvenElectricityUsd: profitability.breakEvenElectricity,
        conditionCurrentlyMet,
        snapshotId: provenance.snapshotId,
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
