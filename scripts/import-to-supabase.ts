/**
 * scripts/import-to-supabase.ts
 *
 * Imports normalized miner data into Supabase.
 * - Reads from scripts/normalized-data.json (output of normalize-csv.ts)
 * - Collects unique coins from miners' minable_coins arrays
 * - Inserts into miners, coins, miner_coins, miner_vendor_links, hosting_providers
 * - Uses upsert to handle re-runs safely
 *
 * Required env vars in .env.local:
 *   SUPABASE_URL (or PUBLIC_SUPABASE_URL)
 *   SUPABASE_SERVICE_ROLE_KEY
 *
 * Usage:
 *   1. First run: npx tsx scripts/normalize-csv.ts
 *   2. Then run:  npx tsx scripts/import-to-supabase.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';

// Load .env.local
config({ path: path.join(process.cwd(), '.env.local') });

const NORMALIZED_DATA_PATH = path.join(process.cwd(), 'scripts', 'normalized-data.json');
const CLOUDINARY_MAPPING_PATH = path.join(process.cwd(), 'scripts', 'cloudinary-mapping.json');

interface VendorLink {
  domain: string;
  url: string;
}

interface NormalizedMiner {
  id: string;
  full_name: string;
  manufacturer: string;
  model: string;
  also_known_as: string | null;
  algorithm: string;
  hashrate: number;
  hashrate_unit: string;
  power_watts: number;
  noise_db: number | null;
  cooling: 'air' | 'hydro' | 'immersion' | 'passive';
  voltage: string | null;
  rack_format: string | null;
  interface: string | null;
  weight_grams: number | null;
  dimensions: string | null;
  temp_range: string | null;
  humidity_range: string | null;
  release_date: string | null;
  description: string | null;
  additional_info: string | null;
  firmware_link: string | null;
  image_slug: string;
  original_image_url: string | null;
  source_url: string | null;
  minable_coins: string[];
  vendor_links: VendorLink[];
}

interface NormalizedOutput {
  miners: NormalizedMiner[];
  coins: { symbol: string; icon_url: string }[];
  stats: {
    total_miners: number;
    total_coins: number;
    total_vendor_links: number;
    manufacturers: number;
    algorithms: number;
  };
  normalized_at: string;
}

interface CloudinaryMapping {
  miners: Record<string, string>;
  coins: Record<string, string>;
}

// CoinGecko ID mapping for known coins
const COINGECKO_MAP: Record<string, { name: string; coingecko_id: string }> = {
  BTC: { name: 'Bitcoin', coingecko_id: 'bitcoin' },
  ETH: { name: 'Ethereum', coingecko_id: 'ethereum' },
  LTC: { name: 'Litecoin', coingecko_id: 'litecoin' },
  DOGE: { name: 'Dogecoin', coingecko_id: 'dogecoin' },
  ETC: { name: 'Ethereum Classic', coingecko_id: 'ethereum-classic' },
  KAS: { name: 'Kaspa', coingecko_id: 'kaspa' },
  ALPH: { name: 'Alephium', coingecko_id: 'alephium' },
  HNS: { name: 'Handshake', coingecko_id: 'handshake' },
  BCH: { name: 'Bitcoin Cash', coingecko_id: 'bitcoin-cash' },
  BSV: { name: 'Bitcoin SV', coingecko_id: 'bitcoin-sv' },
  XEC: { name: 'eCash', coingecko_id: 'ecash' },
  ALEO: { name: 'Aleo', coingecko_id: 'aleo' },
  CKB: { name: 'Nervos Network', coingecko_id: 'nervos-network' },
  SC: { name: 'Siacoin', coingecko_id: 'siacoin' },
  DCR: { name: 'Decred', coingecko_id: 'decred' },
  ZEC: { name: 'Zcash', coingecko_id: 'zcash' },
  DASH: { name: 'Dash', coingecko_id: 'dash' },
  RVN: { name: 'Ravencoin', coingecko_id: 'ravencoin' },
};

// Hosting provider data (matches src/data/hosting-providers.ts)
const HOSTING_PROVIDERS = [
  {
    name: 'OneMiners',
    slug: 'oneminers',
    location: 'Global (Nigeria, Ethiopia, Dubai, USA, EU)',
    price_per_kwh_usd: 0.048,
    services: ['150 MW capacity', 'Global Locations', '$500 Affiliate Bonus'],
    website_url: 'https://oneminers.com',
    description: '24/7 Monitoring + Insurance',
    is_verified: true,
  },
  {
    name: 'Munich International Mining (MIM)',
    slug: 'munich-international-mining',
    location: 'Ethiopia / Paraguay',
    price_per_kwh_usd: 0.055,
    services: ['100% Hydro Power', 'German Support', 'Hardware Logistics'],
    website_url: 'https://mim.farm',
    description: 'Managed Facility',
    is_verified: true,
  },
  {
    name: 'D-Central',
    slug: 'd-central',
    location: 'Canada (Quebec)',
    price_per_kwh_usd: 0.065,
    services: ['ASIC Repair', 'Hydro-Quebec Power', 'Carbon Neutral'],
    website_url: 'https://d-central.tech',
    description: 'Certified Repair Center On-site',
    is_verified: true,
  },
  {
    name: 'QuoteColo',
    slug: 'quotecolo',
    location: 'USA (Multiple)',
    price_per_kwh_usd: 0.0575,
    services: ['Aggregator', 'All-in Pricing', 'North Dakota Facilities'],
    website_url: 'https://www.quotecolo.com',
    description: 'Tier 3 Datacenters',
    is_verified: true,
  },
  {
    name: 'EZ Blockchain',
    slug: 'ez-blockchain',
    location: 'USA (Texas/Utah)',
    price_per_kwh_usd: 0.067,
    services: ['Flared Gas Power', 'Immersion Options', 'Mobile Containers'],
    website_url: 'https://ezblockchain.net',
    description: 'Remote Monitoring',
    is_verified: true,
  },
  {
    name: 'Compass Mining',
    slug: 'compass-mining',
    location: 'North America',
    price_per_kwh_usd: 0.065,
    services: ['Retail Focused', 'Hardware Marketplace', 'Easy Start'],
    website_url: 'https://compassmining.io',
    description: 'Various Partners',
    is_verified: false,
  },
  {
    name: 'Gryphon Digital',
    slug: 'gryphon-digital',
    location: 'Canada / USA',
    price_per_kwh_usd: 0.03,
    services: ['Carbon Negative Strategy', 'Ultra Low Cost', 'Public Company'],
    website_url: 'https://gryphondigitalmining.com',
    description: 'Enterprise Grade',
    is_verified: false,
  },
  {
    name: 'Bitkern',
    slug: 'bitkern',
    location: 'USA / Venezuela',
    price_per_kwh_usd: 0.048,
    services: ['Low Cost Venezuela', 'US Hosting', 'Large Scale'],
    website_url: 'https://bitkern.com',
    description: 'Gated Facilities',
    is_verified: false,
  },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Normalize hashrate_unit to match PostgreSQL enum values.
 * CSV has "Th/s", enum expects "TH/s"
 */
function normalizeHashrateUnit(unit: string): string {
  const normalized = unit.trim();
  const map: Record<string, string> = {
    'h/s': 'H/s',
    'kh/s': 'kH/s',
    'mh/s': 'MH/s',
    'gh/s': 'GH/s',
    'th/s': 'TH/s',
    'ph/s': 'PH/s',
    'eh/s': 'EH/s',
  };
  return map[normalized.toLowerCase()] || 'TH/s';
}

/**
 * Derive a display name from a vendor domain.
 * e.g. "bt-miners.com" → "BT-Miners"
 */
function vendorNameFromDomain(domain: string): string {
  // Remove TLD
  const name = domain.replace(/\.(com|net|org|io|de|co\.uk|shop|store)$/i, '');
  // Capitalize each part
  return name
    .split(/[-.]/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('-');
}

/**
 * Collect unique coin symbols from all miners' minable_coins arrays.
 */
function collectUniqueCoins(miners: NormalizedMiner[]): string[] {
  const coinSet = new Set<string>();
  for (const miner of miners) {
    for (const coin of miner.minable_coins) {
      const symbol = coin.trim().toUpperCase();
      if (symbol) {
        coinSet.add(symbol);
      }
    }
  }
  return Array.from(coinSet).sort();
}

async function main() {
  console.log('='.repeat(60));
  console.log('  Supabase Data Importer');
  console.log('='.repeat(60));

  // Check env vars
  const supabaseUrl = process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error('\nError: Missing Supabase credentials in .env.local');
    console.error('Required: SUPABASE_URL (or PUBLIC_SUPABASE_URL), SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }

  // Check normalized data file
  if (!fs.existsSync(NORMALIZED_DATA_PATH)) {
    console.error(`\nError: Normalized data not found at ${NORMALIZED_DATA_PATH}`);
    console.error('Run normalize-csv.ts first: npx tsx scripts/normalize-csv.ts');
    process.exit(1);
  }

  // Load normalized data
  console.log('\nLoading normalized data...');
  const data: NormalizedOutput = JSON.parse(fs.readFileSync(NORMALIZED_DATA_PATH, 'utf-8'));
  console.log(`Found ${data.miners.length} miners`);

  // Collect unique coins from miners (data.coins may be empty)
  const uniqueCoins = collectUniqueCoins(data.miners);
  console.log(`Found ${uniqueCoins.length} unique coins from miners`);

  // Load cloudinary mapping if available
  let cloudinaryMapping: CloudinaryMapping | null = null;
  if (fs.existsSync(CLOUDINARY_MAPPING_PATH)) {
    try {
      cloudinaryMapping = JSON.parse(fs.readFileSync(CLOUDINARY_MAPPING_PATH, 'utf-8'));
      console.log(
        `Loaded Cloudinary mapping: ${Object.keys(cloudinaryMapping!.miners).length} miners, ${Object.keys(cloudinaryMapping!.coins).length} coins`
      );
    } catch {
      console.log('Could not load Cloudinary mapping, will use default slugs');
    }
  }

  // Create Supabase client with service role key (bypasses RLS)
  const supabase = createClient(supabaseUrl, supabaseKey);

  // Stats
  const stats = {
    coinsUpserted: 0,
    minersUpserted: 0,
    minerCoinsUpserted: 0,
    vendorLinksUpserted: 0,
    hostingProvidersUpserted: 0,
    errors: 0,
  };

  // -------------------------------------------------------------------------
  // 1. Insert Coins (collected from miners' minable_coins)
  // -------------------------------------------------------------------------
  console.log('\n' + '='.repeat(60));
  console.log(`Upserting ${uniqueCoins.length} coins...`);
  console.log('-'.repeat(60));

  for (let i = 0; i < uniqueCoins.length; i++) {
    const symbol = uniqueCoins[i];
    const known = COINGECKO_MAP[symbol];
    const iconSlug = `coins/${symbol.toLowerCase()}`;

    try {
      const { error } = await supabase.from('coins').upsert(
        {
          symbol,
          name: known?.name ?? symbol,
          coingecko_id: known?.coingecko_id ?? null,
          icon_slug: iconSlug,
          is_active: true,
        },
        { onConflict: 'symbol' }
      );

      if (error) {
        console.error(`  [${i + 1}/${uniqueCoins.length}] Error: ${symbol} - ${error.message}`);
        stats.errors++;
      } else {
        const tag = known ? '(CoinGecko mapped)' : '';
        console.log(`  [${i + 1}/${uniqueCoins.length}] ${symbol} ${tag}`);
        stats.coinsUpserted++;
      }
    } catch (err) {
      console.error(`  [${i + 1}/${uniqueCoins.length}] Failed: ${symbol} - ${err}`);
      stats.errors++;
    }

    await sleep(50);
  }

  // -------------------------------------------------------------------------
  // 2. Insert Miners + miner_coins + miner_vendor_links
  // -------------------------------------------------------------------------
  console.log('\n' + '='.repeat(60));
  console.log(`Upserting ${data.miners.length} miners...`);
  console.log('-'.repeat(60));

  for (let i = 0; i < data.miners.length; i++) {
    const miner = data.miners[i];

    try {
      const { error } = await supabase.from('miners').upsert(
        {
          id: miner.id,
          full_name: miner.full_name,
          manufacturer: miner.manufacturer,
          model: miner.model,
          also_known_as: miner.also_known_as,
          algorithm: miner.algorithm,
          hashrate: miner.hashrate,
          hashrate_unit: normalizeHashrateUnit(miner.hashrate_unit),
          power_watts: miner.power_watts,
          noise_db: miner.noise_db,
          cooling: miner.cooling,
          voltage: miner.voltage,
          rack_format: miner.rack_format,
          interface: miner.interface,
          weight_grams: miner.weight_grams,
          dimensions: miner.dimensions,
          temp_range: miner.temp_range,
          humidity_range: miner.humidity_range,
          release_date: miner.release_date,
          description: miner.description,
          additional_info: miner.additional_info,
          firmware_link: miner.firmware_link,
          image_slug: miner.image_slug,
          original_image_url: miner.original_image_url,
          source_url: miner.source_url,
          is_active: true,
          is_featured: false,
        },
        { onConflict: 'id' }
      );

      if (error) {
        console.error(`  [${i + 1}/${data.miners.length}] Error: ${miner.id} - ${error.message}`);
        stats.errors++;
        continue;
      }

      if ((i + 1) % 50 === 0 || i === data.miners.length - 1) {
        console.log(`  [${i + 1}/${data.miners.length}] ${miner.id}`);
      }
      stats.minersUpserted++;

      // Insert miner_coins with icon slug
      for (const coinSymbol of miner.minable_coins) {
        const symbol = coinSymbol.trim().toUpperCase();
        if (!symbol) continue;

        const { error: coinError } = await supabase.from('miner_coins').upsert(
          {
            miner_id: miner.id,
            coin_symbol: symbol,
            coin_icon_slug: `coins/${symbol.toLowerCase()}`,
          },
          { onConflict: 'miner_id,coin_symbol' }
        );

        if (coinError) {
          // Coin might not exist in coins table yet — log but don't count as error
          if (coinError.message.includes('foreign key')) {
            console.warn(`    Skipping miner_coin: ${symbol} not in coins table`);
          }
        } else {
          stats.minerCoinsUpserted++;
        }
      }

      // Upsert vendor_links with vendor_name
      for (const vendor of miner.vendor_links) {
        const { error: vendorError } = await supabase.from('miner_vendor_links').upsert(
          {
            miner_id: miner.id,
            vendor_domain: vendor.domain,
            vendor_name: vendorNameFromDomain(vendor.domain),
            url: vendor.url,
            is_affiliate: false,
          },
          { onConflict: 'miner_id,url' }
        );

        if (!vendorError) {
          stats.vendorLinksUpserted++;
        }
      }
    } catch (err) {
      console.error(`  [${i + 1}/${data.miners.length}] Failed: ${miner.id} - ${err}`);
      stats.errors++;
    }

    // Rate limit — small delay every row
    if ((i + 1) % 10 === 0) {
      await sleep(50);
    }
  }

  // -------------------------------------------------------------------------
  // 3. Insert Hosting Providers
  // -------------------------------------------------------------------------
  console.log('\n' + '='.repeat(60));
  console.log(`Upserting ${HOSTING_PROVIDERS.length} hosting providers...`);
  console.log('-'.repeat(60));

  for (let i = 0; i < HOSTING_PROVIDERS.length; i++) {
    const provider = HOSTING_PROVIDERS[i];

    try {
      const { error } = await supabase.from('hosting_providers').upsert(
        {
          name: provider.name,
          slug: provider.slug,
          location: provider.location,
          price_per_kwh_usd: provider.price_per_kwh_usd,
          services: provider.services,
          website_url: provider.website_url,
          description: provider.description,
          is_verified: provider.is_verified,
          is_active: true,
        },
        { onConflict: 'slug' }
      );

      if (error) {
        console.error(`  [${i + 1}/${HOSTING_PROVIDERS.length}] Error: ${provider.slug} - ${error.message}`);
        stats.errors++;
      } else {
        console.log(`  [${i + 1}/${HOSTING_PROVIDERS.length}] ${provider.name}`);
        stats.hostingProvidersUpserted++;
      }
    } catch (err) {
      console.error(`  [${i + 1}/${HOSTING_PROVIDERS.length}] Failed: ${provider.slug} - ${err}`);
      stats.errors++;
    }

    await sleep(50);
  }

  // -------------------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------------------
  console.log('\n' + '='.repeat(60));
  console.log('  IMPORT SUMMARY');
  console.log('='.repeat(60));
  console.log(
    `Imported: ${stats.minersUpserted} miners, ${stats.vendorLinksUpserted} vendor links, ${stats.coinsUpserted} coins, ${stats.hostingProvidersUpserted} hosting providers`
  );
  console.log(`Miner-Coin links:      ${stats.minerCoinsUpserted}`);
  console.log(`Errors:                ${stats.errors}`);
  console.log('='.repeat(60));

  if (stats.errors > 0) {
    process.exit(1);
  }
}

main().catch(console.error);
