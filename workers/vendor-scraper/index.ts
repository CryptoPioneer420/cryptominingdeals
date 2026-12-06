import {
  runCompliantVendorScrapeCycle,
  type ScraperEnv,
} from '../../src/services/scrapers/orchestrator';

interface CronScheduledController {
  scheduledTime?: number;
  cron?: string;
}

interface CronExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

export default {
  async scheduled(
    _controller: CronScheduledController,
    env: ScraperEnv,
    ctx: CronExecutionContext
  ): Promise<void> {
    ctx.waitUntil(
      runCompliantVendorScrapeCycle(env, { minIntervalMs: 2000 })
        .then((summary) => {
          console.log('[vendor-scraper] Scheduled cycle complete:', JSON.stringify(summary));
        })
        .catch((err) => {
          console.error('[vendor-scraper] Scheduled cycle failed:', err);
          throw err;
        })
    );
  },
};
