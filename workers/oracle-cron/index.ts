import { fetchAndPersistLiveOracleSnapshot, type LiveFetcherEnv } from '../../src/services/oracles/liveFetcher';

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
    env: LiveFetcherEnv,
    ctx: CronExecutionContext
  ): Promise<void> {
    ctx.waitUntil(
      fetchAndPersistLiveOracleSnapshot(env)
        .then(({ snapshot }) => {
          console.log(
            `[oracle-cron] Persisted snapshot ${snapshot.snapshotId} (${snapshot.freshnessStatus})`
          );
        })
        .catch((err) => {
          console.error('[oracle-cron] Scheduled oracle run failed:', err);
          throw err;
        })
    );
  },
};
