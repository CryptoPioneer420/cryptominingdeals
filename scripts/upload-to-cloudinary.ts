/**
 * scripts/upload-to-cloudinary.ts
 *
 * Uploads downloaded images to Cloudinary
 * - Reads images from images/miners/ and images/coins/
 * - Uploads to Cloudinary folders "miners" and "coins"
 * - Saves mapping to scripts/cloudinary-mapping.json
 *
 * Required env vars in .env.local:
 *   CLOUDINARY_CLOUD_NAME
 *   CLOUDINARY_API_KEY
 *   CLOUDINARY_API_SECRET
 *
 * Usage: npx tsx scripts/upload-to-cloudinary.ts
 */

import * as fs from 'fs';
import * as path from 'path';
import { config } from 'dotenv';
import { v2 as cloudinary, UploadApiResponse } from 'cloudinary';

// Load .env.local
config({ path: path.join(process.cwd(), '.env.local') });

const MINERS_DIR = path.join(process.cwd(), 'images', 'miners');
const COINS_DIR = path.join(process.cwd(), 'images', 'coins');
const MAPPING_OUTPUT = path.join(process.cwd(), 'scripts', 'cloudinary-mapping.json');

interface CloudinaryMapping {
  miners: Record<string, string>;
  coins: Record<string, string>;
  uploadedAt: string;
  stats: {
    minersUploaded: number;
    coinsUploaded: number;
    minersSkipped: number;
    coinsSkipped: number;
    failed: number;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function uploadToCloudinary(
  localPath: string,
  publicId: string,
  folder: string
): Promise<UploadApiResponse> {
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload(
      localPath,
      {
        public_id: publicId,
        folder: folder,
        overwrite: false,
        resource_type: 'image',
        format: 'webp',
        transformation: [
          { quality: 'auto:good' },
          { fetch_format: 'auto' },
        ],
      },
      (error, result) => {
        if (error) {
          reject(error);
        } else if (result) {
          resolve(result);
        } else {
          reject(new Error('No result from Cloudinary'));
        }
      }
    );
  });
}

async function checkIfExists(publicId: string): Promise<boolean> {
  try {
    await cloudinary.api.resource(publicId);
    return true;
  } catch {
    return false;
  }
}

async function main() {
  console.log('='.repeat(60));
  console.log('  Cloudinary Image Uploader');
  console.log('='.repeat(60));

  // Check env vars
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    console.error('\nError: Missing Cloudinary credentials in .env.local');
    console.error('Required: CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET');
    process.exit(1);
  }

  // Configure Cloudinary
  cloudinary.config({
    cloud_name: cloudName,
    api_key: apiKey,
    api_secret: apiSecret,
    secure: true,
  });

  console.log(`\nConfigured for Cloudinary: ${cloudName}`);

  // Load existing mapping if available
  let mapping: CloudinaryMapping = {
    miners: {},
    coins: {},
    uploadedAt: new Date().toISOString(),
    stats: {
      minersUploaded: 0,
      coinsUploaded: 0,
      minersSkipped: 0,
      coinsSkipped: 0,
      failed: 0,
    },
  };

  if (fs.existsSync(MAPPING_OUTPUT)) {
    try {
      const existingMapping = JSON.parse(fs.readFileSync(MAPPING_OUTPUT, 'utf-8'));
      mapping.miners = existingMapping.miners || {};
      mapping.coins = existingMapping.coins || {};
      console.log(`Loaded existing mapping with ${Object.keys(mapping.miners).length} miners and ${Object.keys(mapping.coins).length} coins`);
    } catch {
      console.log('Could not load existing mapping, starting fresh');
    }
  }

  // Check directories
  if (!fs.existsSync(MINERS_DIR)) {
    console.error(`\nError: Miners directory not found: ${MINERS_DIR}`);
    console.error('Run download-images.ts first');
    process.exit(1);
  }

  // Get files
  const minerFiles = fs.existsSync(MINERS_DIR)
    ? fs.readdirSync(MINERS_DIR).filter((f) => /\.(webp|jpg|jpeg|png)$/i.test(f))
    : [];
  const coinFiles = fs.existsSync(COINS_DIR)
    ? fs.readdirSync(COINS_DIR).filter((f) => /\.(webp|jpg|jpeg|png)$/i.test(f))
    : [];

  console.log(`\nFound ${minerFiles.length} miner images`);
  console.log(`Found ${coinFiles.length} coin icons`);

  // Upload miner images
  console.log('\n' + '='.repeat(60));
  console.log('Uploading miner images...');
  console.log('-'.repeat(60));

  for (let i = 0; i < minerFiles.length; i++) {
    const filename = minerFiles[i];
    const localPath = path.join(MINERS_DIR, filename);
    const publicId = path.basename(filename, path.extname(filename));
    const fullPublicId = `miners/${publicId}`;

    // Skip if already in mapping
    if (mapping.miners[publicId]) {
      console.log(`[${i + 1}/${minerFiles.length}] Exists in mapping: ${publicId}`);
      mapping.stats.minersSkipped++;
      continue;
    }

    try {
      // Check if exists in Cloudinary
      const exists = await checkIfExists(fullPublicId);
      if (exists) {
        const url = cloudinary.url(fullPublicId, {
          format: 'webp',
          quality: 'auto:good',
        });
        mapping.miners[publicId] = url;
        console.log(`[${i + 1}/${minerFiles.length}] Already on Cloudinary: ${publicId}`);
        mapping.stats.minersSkipped++;
        continue;
      }

      // Upload
      const result = await uploadToCloudinary(localPath, publicId, 'miners');
      mapping.miners[publicId] = result.secure_url;
      console.log(`[${i + 1}/${minerFiles.length}] Uploaded: ${publicId}`);
      mapping.stats.minersUploaded++;

      // Rate limit
      await sleep(100);
    } catch (err) {
      console.error(`[${i + 1}/${minerFiles.length}] Failed: ${publicId} - ${err}`);
      mapping.stats.failed++;
    }
  }

  // Upload coin icons
  console.log('\n' + '='.repeat(60));
  console.log('Uploading coin icons...');
  console.log('-'.repeat(60));

  for (let i = 0; i < coinFiles.length; i++) {
    const filename = coinFiles[i];
    const localPath = path.join(COINS_DIR, filename);
    const publicId = path.basename(filename, path.extname(filename));
    const fullPublicId = `coins/${publicId}`;

    // Skip if already in mapping
    if (mapping.coins[publicId]) {
      console.log(`[${i + 1}/${coinFiles.length}] Exists in mapping: ${publicId}`);
      mapping.stats.coinsSkipped++;
      continue;
    }

    try {
      // Check if exists in Cloudinary
      const exists = await checkIfExists(fullPublicId);
      if (exists) {
        const url = cloudinary.url(fullPublicId, {
          format: 'webp',
          quality: 'auto:good',
        });
        mapping.coins[publicId] = url;
        console.log(`[${i + 1}/${coinFiles.length}] Already on Cloudinary: ${publicId}`);
        mapping.stats.coinsSkipped++;
        continue;
      }

      // Upload
      const result = await uploadToCloudinary(localPath, publicId, 'coins');
      mapping.coins[publicId] = result.secure_url;
      console.log(`[${i + 1}/${coinFiles.length}] Uploaded: ${publicId}`);
      mapping.stats.coinsUploaded++;

      // Rate limit
      await sleep(100);
    } catch (err) {
      console.error(`[${i + 1}/${coinFiles.length}] Failed: ${publicId} - ${err}`);
      mapping.stats.failed++;
    }
  }

  // Update timestamp
  mapping.uploadedAt = new Date().toISOString();

  // Save mapping
  fs.writeFileSync(MAPPING_OUTPUT, JSON.stringify(mapping, null, 2));
  console.log(`\nMapping saved to: ${MAPPING_OUTPUT}`);

  // Summary
  console.log('\n' + '='.repeat(60));
  console.log('  SUMMARY');
  console.log('='.repeat(60));
  console.log(`Cloud Name:     ${cloudName}`);
  console.log(`Miners:         ${mapping.stats.minersUploaded} uploaded, ${mapping.stats.minersSkipped} skipped`);
  console.log(`Coins:          ${mapping.stats.coinsUploaded} uploaded, ${mapping.stats.coinsSkipped} skipped`);
  console.log(`Failed:         ${mapping.stats.failed}`);
  console.log(`Total in map:   ${Object.keys(mapping.miners).length} miners, ${Object.keys(mapping.coins).length} coins`);
  console.log('='.repeat(60));

  // Print some example URLs
  const minerKeys = Object.keys(mapping.miners).slice(0, 3);
  if (minerKeys.length > 0) {
    console.log('\nExample miner URLs:');
    minerKeys.forEach((key) => {
      console.log(`  ${key}: ${mapping.miners[key]}`);
    });
  }

  const coinKeys = Object.keys(mapping.coins).slice(0, 3);
  if (coinKeys.length > 0) {
    console.log('\nExample coin URLs:');
    coinKeys.forEach((key) => {
      console.log(`  ${key}: ${mapping.coins[key]}`);
    });
  }
}

main().catch(console.error);
