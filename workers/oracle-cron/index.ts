import { fetchAndPersistLiveOracleSnapshot, type LiveFetcherEnv } from '../../src/services/oracles/liveFetcher';

export default {
  async scheduled(
    _controller: ScheduledController,
    env: LiveFetcherEnv,
    ctx: ExecutionContext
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
