/**
 * scripts/normalize-csv.ts
 *
 * Reads asicminervalue.com_Data.csv, normalizes all fields, and outputs
 * a cleaned JSON file ready for Supabase import.
 *
 * Normalizations:
 *   - Cooling: 29 variants → 4 categories (air, hydro, immersion, passive)
 *   - Power: "XXXXw" → number (watts)
 *   - Noise: "75dB" → number | null
 *   - Weight: "17550g" → number (grams) | null
 *   - Release Date: "Jan 2025" → "2025-01-01"
 *   - Minable Coins: newline/comma separated → string[]
 *   - Vendor Links: newline separated URLs → { domain, url }[]
 *
 * Usage: npx tsx scripts/normalize-csv.ts
 */

import { parse } from 'csv-parse/sync';
import * as fs from 'fs';
import * as path from 'path';

const CSV_PATH = path.join(process.cwd(), 'asicminervalue.com_Data.csv');
const OUTPUT_PATH = path.join(process.cwd(), 'scripts', 'normalized-data.json');

interface CSVRow {
  ASIC_Miner_Model: string;
  Manufacturer: string;
  Model: string;
  Also_known_as?: string;
  Algorithm: string;
  Hashrate: string;
  'Hashrate Unit': string;
  Power_value: string;
  Noise_level?: string;
  Cooling?: string;
  Voltage?: string;
  Rack_format?: string;
  Interface?: string;
  Weight?: string;
  Size?: string;
  Temperature?: string;
  Humidity?: string;
  Release: string;
  Description?: string;
  Additional_info?: string;
  Firmwares_Link?: string;
  Model_Image_LInk?: string;
  Model_Link?: string;
  Minable_Coins?: string;
  Minable_Coins_Pictures?: string;
  Vendors_Links?: string;
  [key: string]: string | undefined;
}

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

// ============================================================================
// NORMALIZATION FUNCTIONS
// ============================================================================

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[()]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function normalizeCooling(raw: string | undefined): 'air' | 'hydro' | 'immersion' | 'passive' {
  if (!raw) return 'air';
  const val = raw.toLowerCase().trim();

  // Hydro/Water cooling
  if (/hydro|water|liquid/.test(val) && !/immersion|immersed/.test(val)) {
    return 'hydro';
  }

  // Immersion cooling
  if (/immersion|oil|immersed/.test(val)) {
    return 'immersion';
  }

  // Passive cooling
  if (/heater|fanless|passive/.test(val)) {
    return 'passive';
  }

  // Default to air (includes: Air, Fan, 12038, etc.)
  return 'air';
}

function parsePower(raw: string | undefined): number {
  if (!raw) return 0;
  const match = raw.match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 0;
}

function parseNoise(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = raw.match(/(\d+)/);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return isNaN(n) ? null : n;
}

function parseWeight(raw: string | undefined): number | null {
  if (!raw) return null;
  const match = raw.match(/(\d+)/);
  if (!match) return null;
  const n = parseInt(match[1], 10);
  return isNaN(n) ? null : n;
}

function parseReleaseDate(raw: string | undefined): string | null {
  if (!raw) return null;

  const months: Record<string, string> = {
    Jan: '01',
    Feb: '02',
    Mar: '03',
    Apr: '04',
    May: '05',
    Jun: '06',
    Jul: '07',
    Aug: '08',
    Sep: '09',
    Oct: '10',
    Nov: '11',
    Dec: '12',
  };

  const match = raw.match(/^(\w{3})\s+(\d{4})$/);
  if (!match) return null;

  const mm = months[match[1]];
  if (!mm) return null;

  return `${match[2]}-${mm}-01`;
}

function parseCoins(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[,\n\r]+/)
    .map((c) => c.trim().toUpperCase())
    .filter(Boolean)
    .filter((c, i, arr) => arr.indexOf(c) === i); // Unique
}

function parseCoinPictures(raw: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw) return map;

  const urls = raw
    .split(/[\n\r]+/)
    .map((u) => u.trim())
    .filter(Boolean);

  for (const url of urls) {
    const match = url.match(/\/([a-z0-9_]+)\.(png|jpg|jpeg|webp|svg)$/i);
    if (match) {
      const ticker = match[1].toUpperCase();
      if (!map.has(ticker)) {
        map.set(ticker, url);
      }
    }
  }

  return map;
}

function parseVendorLinks(raw: string | undefined): VendorLink[] {
  if (!raw) return [];

  return raw
    .split(/[\n\r]+/)
    .map((u) => u.trim())
    .filter((u) => u.startsWith('http'))
    .map((url) => {
      const match = url.match(/https?:\/\/(?:www\.)?([^/]+)/);
      return {
        domain: match?.[1] || 'unknown',
        url,
      };
    });
}

function cleanString(val: string | undefined): string | null {
  if (!val) return null;
  const cleaned = val.trim();
  return cleaned || null;
}

// ============================================================================
// MAIN
// ============================================================================

async function main() {
  console.log('='.repeat(60));
  console.log('  CSV Normalizer');
  console.log('='.repeat(60));

  // Check if CSV exists
  if (!fs.existsSync(CSV_PATH)) {
    console.error(`\nError: CSV file not found at ${CSV_PATH}`);
    process.exit(1);
  }

  // Read and parse CSV
  console.log('\nReading CSV...');
  const csvContent = fs.readFileSync(CSV_PATH, 'utf-8');
  const records: CSVRow[] = parse(csvContent, {
    columns: true,
    delimiter: ';',
    bom: true,
    skip_empty_lines: true,
  });

  console.log(`Found ${records.length} miners in CSV\n`);

  // Track unique data
  const allCoins = new Map<string, string>();
  const manufacturers = new Set<string>();
  const algorithms = new Set<string>();
  let totalVendorLinks = 0;

  // Normalize miners
  console.log('Normalizing miners...');
  const miners: NormalizedMiner[] = [];

  for (const row of records) {
    const manufacturer = row.Manufacturer?.trim() || 'Unknown';
    const model = row.Model?.trim() || 'Unknown';
    const id = slugify(`${manufacturer}-${model}`);

    manufacturers.add(manufacturer);
    algorithms.add(row.Algorithm?.trim() || 'Unknown');

    // Parse coins and pictures
    const coins = parseCoins(row.Minable_Coins);
    const coinPictures = parseCoinPictures(row.Minable_Coins_Pictures);

    // Collect unique coins
    for (const coin of coins) {
      if (!allCoins.has(coin) && coinPictures.has(coin)) {
        allCoins.set(coin, coinPictures.get(coin)!);
      }
    }

    // Parse vendor links
    const vendorLinks = parseVendorLinks(row.Vendors_Links);
    totalVendorLinks += vendorLinks.length;

    const miner: NormalizedMiner = {
      id,
      full_name: row.ASIC_Miner_Model?.trim() || `${manufacturer} ${model}`,
      manufacturer,
      model,
      also_known_as: cleanString(row.Also_known_as),
      algorithm: row.Algorithm?.trim() || 'Unknown',
      hashrate: parseFloat(row.Hashrate) || 0,
      hashrate_unit: row['Hashrate Unit']?.trim() || 'Th/s',
      power_watts: parsePower(row.Power_value),
      noise_db: parseNoise(row.Noise_level),
      cooling: normalizeCooling(row.Cooling),
      voltage: cleanString(row.Voltage),
      rack_format: cleanString(row.Rack_format),
      interface: cleanString(row.Interface),
      weight_grams: parseWeight(row.Weight),
      dimensions: cleanString(row.Size),
      temp_range: cleanString(row.Temperature),
      humidity_range: cleanString(row.Humidity),
      release_date: parseReleaseDate(row.Release),
      description: cleanString(row.Description),
      additional_info: cleanString(row.Additional_info),
      firmware_link: cleanString(row.Firmwares_Link),
      image_slug: `miners/${slugify(manufacturer)}/${slugify(model)}`,
      original_image_url: cleanString(row.Model_Image_LInk),
      source_url: cleanString(row.Model_Link),
      minable_coins: coins,
      vendor_links: vendorLinks,
    };

    miners.push(miner);
  }

  // Build coins array
  const coins = Array.from(allCoins.entries()).map(([symbol, icon_url]) => ({
    symbol,
    icon_url,
  }));

  // Build output
  const output: NormalizedOutput = {
    miners,
    coins,
    stats: {
      total_miners: miners.length,
      total_coins: coins.length,
      total_vendor_links: totalVendorLinks,
      manufacturers: manufacturers.size,
      algorithms: algorithms.size,
    },
    normalized_at: new Date().toISOString(),
  };

  // Write output
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(output, null, 2));
  console.log(`\nOutput saved to: ${OUTPUT_PATH}`);

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('  SUMMARY');
  console.log('='.repeat(60));
  console.log(`Total Miners:       ${output.stats.total_miners}`);
  console.log(`Total Coins:        ${output.stats.total_coins}`);
  console.log(`Total Vendor Links: ${output.stats.total_vendor_links}`);
  console.log(`Manufacturers:      ${output.stats.manufacturers}`);
  console.log(`Algorithms:         ${output.stats.algorithms}`);
  console.log('='.repeat(60));

  // Print cooling distribution
  const coolingCounts = { air: 0, hydro: 0, immersion: 0, passive: 0 };
  for (const m of miners) {
    coolingCounts[m.cooling]++;
  }
  console.log('\nCooling Distribution:');
  console.log(`  Air:       ${coolingCounts.air}`);
  console.log(`  Hydro:     ${coolingCounts.hydro}`);
  console.log(`  Immersion: ${coolingCounts.immersion}`);
  console.log(`  Passive:   ${coolingCounts.passive}`);

  // Print top manufacturers
  const mfgCounts = new Map<string, number>();
  for (const m of miners) {
    mfgCounts.set(m.manufacturer, (mfgCounts.get(m.manufacturer) || 0) + 1);
  }
  const topMfg = Array.from(mfgCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  console.log('\nTop 5 Manufacturers:');
  for (const [name, count] of topMfg) {
    console.log(`  ${name}: ${count}`);
  }

  // Print top algorithms
  const algCounts = new Map<string, number>();
  for (const m of miners) {
    algCounts.set(m.algorithm, (algCounts.get(m.algorithm) || 0) + 1);
  }
  const topAlg = Array.from(algCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);

  console.log('\nTop 5 Algorithms:');
  for (const [name, count] of topAlg) {
    console.log(`  ${name}: ${count}`);
  }
}

main().catch(console.error);
