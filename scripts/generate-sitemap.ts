import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Generate sitemap.xml from normalized-data.json
const BASE_URL = 'https://cryptominingdeals.com';

interface MinerData {
  id: string;
}

interface NormalizedData {
  miners: MinerData[];
}

function main() {
  const dataPath = path.join(__dirname, 'normalized-data.json');
  const data: NormalizedData = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));

  const staticPages = [
    { path: '/', priority: '1.0', changefreq: 'daily' },
    { path: '/miners', priority: '0.9', changefreq: 'daily' },
    { path: '/calculator', priority: '0.8', changefreq: 'weekly' },
    { path: '/hosting', priority: '0.7', changefreq: 'weekly' },
    { path: '/heat-recovery', priority: '0.6', changefreq: 'weekly' },
    { path: '/compare', priority: '0.7', changefreq: 'weekly' },
    { path: '/resources', priority: '0.6', changefreq: 'monthly' },
    { path: '/portfolio', priority: '0.5', changefreq: 'weekly' },
  ];

  const today = new Date().toISOString().split('T')[0];

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  // Static pages
  for (const page of staticPages) {
    xml += `  <url>\n`;
    xml += `    <loc>${BASE_URL}${page.path}</loc>\n`;
    xml += `    <lastmod>${today}</lastmod>\n`;
    xml += `    <changefreq>${page.changefreq}</changefreq>\n`;
    xml += `    <priority>${page.priority}</priority>\n`;
    xml += `  </url>\n`;
  }

  // Miner detail pages
  for (const miner of data.miners) {
    xml += `  <url>\n`;
    xml += `    <loc>${BASE_URL}/miners/${miner.id}</loc>\n`;
    xml += `    <lastmod>${today}</lastmod>\n`;
    xml += `    <changefreq>weekly</changefreq>\n`;
    xml += `    <priority>0.8</priority>\n`;
    xml += `  </url>\n`;
  }

  xml += '</urlset>\n';

  const outputPath = path.join(__dirname, '..', 'public', 'sitemap.xml');
  fs.writeFileSync(outputPath, xml, 'utf-8');
  console.log(`Sitemap generated: ${data.miners.length + staticPages.length} URLs → ${outputPath}`);
}

main();
