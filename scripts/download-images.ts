/**
 * scripts/download-images.ts
 *
 * Downloads miner images and coin icons from asicminervalue.com CSV
 * - Reads asicminervalue.com_Data.csv
 * - Downloads miner images to images/miners/{slug}.webp
 * - Downloads coin icons to images/coins/{ticker}.webp
 * - Rate limits: 203ms between downloads
 *
 * Usage: npx tsx scripts/download-images.ts
 */

import { parse } from 'csv-parse/sync';
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';

const CSV_PATH = path.join(process.cwd(), 'asicminervalue.com_Data.csv');
const MINERS_OUTPUT_DIR = path.join(process.cwd(), 'images', 'miners');
const COINS_OUTPUT_DIR = path.join(process.cwd(), 'images', 'coins');
const RATE_LIMIT_MS = 203;

interface CSVRow {
  ASIC_Miner_Model: string;
  Model_Image_LInk: string;
  Manufacturer: string;
  Model: string;
  Minable_Coins: string;
  Minable_Coins_Pictures: string;
  [key: string]: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[()]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function downloadImage(url: string, filepath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!url || !url.startsWith('http')) {
      reject(new Error(`Invalid URL: ${url}`));
      return;
    }

    const protocol = url.startsWith('https') ? https : http;
    const file = fs.createWriteStream(filepath);

    protocol
      .get(url, (response) => {
        // Handle redirects
        if (response.statusCode === 301 || response.statusCode === 302) {
          const redirectUrl = response.headers.location;
          if (redirectUrl) {
            file.close();
            fs.unlinkSync(filepath);
            downloadImage(redirectUrl, filepath).then(resolve).catch(reject);
            return;
          }
        }

        if (response.statusCode !== 200) {
          file.close();
          fs.unlinkSync(filepath);
          reject(new Error(`HTTP ${response.statusCode} for ${url}`));
          return;
        }

        response.pipe(file);
        file.on('finish', () => {
          file.close();
          resolve();
        });
        file.on('error', (err) => {
          file.close();
          fs.unlinkSync(filepath);
          reject(err);
        });
      })
      .on('error', (err) => {
        file.close();
        if (fs.existsSync(filepath)) {
          fs.unlinkSync(filepath);
        }
        reject(err);
      });
  });
}

/**
 * Parse Minable_Coins and Minable_Coins_Pictures columns together.
 * Both are newline-separated and in the same order.
 * Returns a Map of ticker → URL (deduplicated).
 */
function parseCoinMapping(coinsRaw: string, picturesRaw: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!coinsRaw || !picturesRaw) return map;

  // Parse tickers (can be comma or newline separated, with \r characters)
  const tickers = coinsRaw
    .split(/[\n\r]+/)
    .map((c) => c.replace(/,/g, '').trim().toUpperCase())
    .filter(Boolean);

  // Parse URLs (newline separated)
  const urls = picturesRaw
    .split(/[\n\r]+/)
    .map((u) => u.trim())
    .filter((u) => u.startsWith('http'));

  // Zip together by index (same order)
  const minLength = Math.min(tickers.length, urls.length);
  for (let i = 0; i < minLength; i++) {
    const ticker = tickers[i];
    const url = urls[i];
    // Only add if not already in map (deduplicate)
    if (ticker && url && !map.has(ticker)) {
      map.set(ticker, url);
    }
  }

  return map;
}

async function main() {
  console.log('='.repeat(60));
  console.log('  ASIC Miner Image Downloader');
  console.log('='.repeat(60));

  // Check if CSV exists
  if (!fs.existsSync(CSV_PATH)) {
    console.error(`Error: CSV file not found at ${CSV_PATH}`);
    process.exit(1);
  }

  // Create output directories
  fs.mkdirSync(MINERS_OUTPUT_DIR, { recursive: true });
  fs.mkdirSync(COINS_OUTPUT_DIR, { recursive: true });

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

  // Track unique coins
  const coinUrls = new Map<string, string>();

  // Download miner images
  console.log('Downloading miner images...');
  console.log('-'.repeat(60));

  let minerSuccess = 0;
  let minerSkipped = 0;
  let minerFailed = 0;

  for (let i = 0; i < records.length; i++) {
    const row = records[i];
    const manufacturer = row.Manufacturer || '';
    const model = row.Model || '';
    const imageUrl = row.Model_Image_LInk || '';

    if (!manufacturer || !model) {
      console.log(`[${i + 1}/${records.length}] Skipping: Missing manufacturer or model`);
      minerSkipped++;
      continue;
    }

    const slug = `${slugify(manufacturer)}-${slugify(model)}`;
    const filename = `${slug}.webp`;
    const filepath = path.join(MINERS_OUTPUT_DIR, filename);

    // Skip if already downloaded
    if (fs.existsSync(filepath)) {
      console.log(`[${i + 1}/${records.length}] Exists: ${filename}`);
      minerSkipped++;

      // Still collect coin URLs
      const coinPics = parseCoinMapping(row.Minable_Coins || '', row.Minable_Coins_Pictures || '');
      coinPics.forEach((url, ticker) => {
        if (!coinUrls.has(ticker)) {
          coinUrls.set(ticker, url);
        }
      });

      continue;
    }

    if (!imageUrl) {
      console.log(`[${i + 1}/${records.length}] No URL: ${slug}`);
      minerSkipped++;
      continue;
    }

    try {
      await downloadImage(imageUrl, filepath);
      console.log(`[${i + 1}/${records.length}] Downloaded: ${filename}`);
      minerSuccess++;

      // Collect coin URLs
      const coinPics = parseCoinMapping(row.Minable_Coins || '', row.Minable_Coins_Pictures || '');
      coinPics.forEach((url, ticker) => {
        if (!coinUrls.has(ticker)) {
          coinUrls.set(ticker, url);
        }
      });

      await sleep(RATE_LIMIT_MS);
    } catch (err) {
      console.error(`[${i + 1}/${records.length}] Failed: ${slug} - ${err}`);
      minerFailed++;
    }
  }

  console.log('\n' + '-'.repeat(60));
  console.log(`Miner images: ${minerSuccess} downloaded, ${minerSkipped} skipped, ${minerFailed} failed`);

  // Download coin icons
  console.log('\n' + '='.repeat(60));
  console.log('Downloading coin icons...');
  console.log('-'.repeat(60));

  let coinSuccess = 0;
  let coinSkipped = 0;
  let coinFailed = 0;
  const coinEntries = Array.from(coinUrls.entries());

  console.log(`Found ${coinEntries.length} unique coins\n`);

  for (let i = 0; i < coinEntries.length; i++) {
    const [ticker, url] = coinEntries[i];
    const filename = `${ticker.toLowerCase()}.webp`;
    const filepath = path.join(COINS_OUTPUT_DIR, filename);

    // Skip if already downloaded
    if (fs.existsSync(filepath)) {
      console.log(`[${i + 1}/${coinEntries.length}] Exists: ${filename}`);
      coinSkipped++;
      continue;
    }

    if (!url) {
      console.log(`[${i + 1}/${coinEntries.length}] No URL: ${ticker}`);
      coinSkipped++;
      continue;
    }

    try {
      await downloadImage(url, filepath);
      console.log(`[${i + 1}/${coinEntries.length}] Downloaded: ${filename}`);
      coinSuccess++;
      await sleep(RATE_LIMIT_MS);
    } catch (err) {
      console.error(`[${i + 1}/${coinEntries.length}] Failed: ${ticker} - ${err}`);
      coinFailed++;
    }
  }

  console.log('\n' + '-'.repeat(60));
  console.log(`Coin icons: ${coinSuccess} downloaded, ${coinSkipped} skipped, ${coinFailed} failed`);

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('  SUMMARY');
  console.log('='.repeat(60));
  console.log(`Miner images: ${minerSuccess + minerSkipped} total (${MINERS_OUTPUT_DIR})`);
  console.log(`Coin icons:   ${coinSuccess + coinSkipped} total (${COINS_OUTPUT_DIR})`);
  console.log('='.repeat(60));
}

main().catch(console.error);
