import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { fetchAndPersistLiveOracleSnapshot } from '../src/services/oracles/liveFetcher';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

loadDotenv({ path: path.join(ROOT_DIR, '.env.local') });
loadDotenv({ path: path.join(ROOT_DIR, '.env') });

async function main() {
  const { snapshot, persisted } = await fetchAndPersistLiveOracleSnapshot({
    SUPABASE_URL: process.env.SUPABASE_URL,
    PUBLIC_SUPABASE_URL: process.env.PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    COINGECKO_API_KEY: process.env.COINGECKO_API_KEY,
  });

  console.log('=== [run-oracle-snapshot] Live Oracle Snapshot ===');
  console.log(`Mode:             ${snapshot.mode}`);
  console.log(`Snapshot ID:      ${snapshot.snapshotId}`);
  console.log(`Freshness:        ${snapshot.freshnessStatus}`);
  console.log(`Persisted to DB:  ${persisted}`);
  console.log(`Response SHA-256: ${snapshot.responseSha256}`);
  console.log(
    `BTC:  $${snapshot.btc.priceUsd} | D=${snapshot.btc.difficulty} | H=#${snapshot.btc.blockHeight} | R=${snapshot.btc.blockReward}`
  );
  console.log(
    `LTC:  $${snapshot.ltc.priceUsd} | D=${snapshot.ltc.difficulty} | H=#${snapshot.ltc.blockHeight} | R=${snapshot.ltc.blockReward}`
  );
  console.log(
    `DOGE: $${snapshot.doge.priceUsd} | D=${snapshot.doge.difficulty} | H=#${snapshot.doge.blockHeight} | R=${snapshot.doge.blockReward}`
  );
  console.log(`FX (${snapshot.fxSource}): ${JSON.stringify(snapshot.fxRates)}`);
}

main().catch((err) => {
  console.error('[run-oracle-snapshot] Fatal error:', err);
  process.exit(1);
});
