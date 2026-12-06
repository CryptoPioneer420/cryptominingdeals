import { describe, expect, it } from 'vitest';
import { isProductionRelease } from '@/config/gates';
import { generateRobotsTxt } from '@/utils/sitemaps';
import { optimizeCloudinaryUrl } from '@/utils/cloudinary';

describe('Phase 4 — Production Gate & Robots / SEO Rules', () => {
  it('controls isProductionRelease strictly via runtime/process env with fail-closed default false', () => {
    expect(isProductionRelease({})).toBe(false);
    expect(isProductionRelease({ PRODUCTION_RELEASE: 'false' })).toBe(false);
    expect(isProductionRelease({ PRODUCTION_RELEASE: '1' })).toBe(true);
    expect(isProductionRelease({ PRODUCTION_RELEASE: 'true' })).toBe(true);
  });

  it('outputs Disallow: / when PRODUCTION_RELEASE=false and full Allow/Disallow + Sitemap when true', () => {
    const staging = generateRobotsTxt(false, 'https://cryptominingdeals.com');
    expect(staging).toBe('User-agent: *\nDisallow: /\n');

    const prod = generateRobotsTxt(true, 'https://cryptominingdeals.com');
    expect(prod).toContain('User-agent: *');
    expect(prod).toContain('Allow: /');
    expect(prod).toContain('Disallow: /admin/');
    expect(prod).toContain('Disallow: /go/');
    expect(prod).toContain('Disallow: /api/');
    expect(prod).toContain('Sitemap: https://cryptominingdeals.com/sitemap-index.xml');
  });

  it('optimizes Cloudinary asset transforms cleanly for thumbnails (w_96) and detail (w_800)', () => {
    const sample =
      'https://res.cloudinary.com/dluwgr5op/image/upload/e_background_removal/e_trim/c_limit,w_1200/f_auto/q_auto/yeegko831ufaqxujxekx?_a=BAVFB+DW0';
    expect(optimizeCloudinaryUrl(sample, 96)).toContain(',w_96/f_auto/q_auto/');
    expect(optimizeCloudinaryUrl(sample, 800)).toContain(',w_800/f_auto/q_auto/');

    const bareCloudinary =
      'https://res.cloudinary.com/dluwgr5op/image/upload/v1700000000/miner.png';
    expect(optimizeCloudinaryUrl(bareCloudinary, 96)).toBe(
      'https://res.cloudinary.com/dluwgr5op/image/upload/c_limit,w_96,f_auto,q_auto/v1700000000/miner.png'
    );

    const externalUrl = 'https://example.com/miner.png';
    expect(optimizeCloudinaryUrl(externalUrl, 96)).toBe(externalUrl);
    expect(optimizeCloudinaryUrl(undefined, 96)).toBeUndefined();
  });
});
