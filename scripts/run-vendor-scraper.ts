import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { runCompliantVendorScrapeCycle } from '../src/services/scrapers/orchestrator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

loadDotenv({ path: path.join(ROOT_DIR, '.env.local') });
loadDotenv({ path: path.join(ROOT_DIR, '.env') });

async function main() {
  console.log('=== [run-vendor-scraper] Running Compliant Vendor Scraper ===');
  const summary = await runCompliantVendorScrapeCycle(
    {
      SUPABASE_URL: process.env.SUPABASE_URL,
      PUBLIC_SUPABASE_URL: process.env.PUBLIC_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    { minIntervalMs: 2000 }
  );

  console.log('Scrape Cycle Summary:', JSON.stringify(summary, null, 2));
}

main().catch((err) => {
  console.error('[run-vendor-scraper] Fatal error:', err);
  process.exit(1);
});
