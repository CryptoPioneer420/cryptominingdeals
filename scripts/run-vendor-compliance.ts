import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config as loadDotenv } from 'dotenv';
import { runAndPersistComplianceAudit } from '../src/services/scrapers/compliance';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

loadDotenv({ path: path.join(ROOT_DIR, '.env.local') });
loadDotenv({ path: path.join(ROOT_DIR, '.env') });

async function main() {
  console.log('=== [run-vendor-compliance] Auditing 25 Phase-3 Vendors ===');
  const records = await runAndPersistComplianceAudit(
    {
      SUPABASE_URL: process.env.SUPABASE_URL,
      PUBLIC_SUPABASE_URL: process.env.PUBLIC_SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
    },
    { minIntervalMs: 2000 }
  );

  for (const r of records) {
    console.log(
      `${r.vendorId.padEnd(26)} | status=${r.status.padEnd(14)} | platform=${r.platform.padEnd(11)} | robots=${String(r.robotsAllowsPaths).padEnd(5)} | tos=${r.tosScrapingClause.padEnd(9)} | tosUrl=${r.tosUrl ?? 'none'}`
    );
  }

  const eligible = records.filter(
    (r) => r.status === 'listed' && r.robotsAllowsPaths && r.tosScrapingClause === 'none'
  );
  const blocked = records.filter((r) => r.status === 'blocked');
  const manualOrFeed = records.filter((r) => r.status === 'manual_or_feed');

  console.log('\nSummary:');
  console.log(`  Total audited:    ${records.length}`);
  console.log(`  Scraping allowed: ${eligible.length}`);
  console.log(`  Manual / Feed:    ${manualOrFeed.length}`);
  console.log(`  Blocked:          ${blocked.length}`);
}

main().catch((err) => {
  console.error('[run-vendor-compliance] Fatal error:', err);
  process.exit(1);
});
