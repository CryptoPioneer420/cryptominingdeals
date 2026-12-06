import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assertSafePublicUrl,
  assertSameOrigin,
  safeExternalFetch,
} from '@/lib/security';
import { MerchantOfferRowSchema } from '@/lib/merchantFeed';

describe('Security Hardening — SSRF, CSRF, Privilege Escalation & Size Caps', () => {
  it('blocks private/internal/metadata/credential/non-HTTP SSRF targets while allowing public HTTPS URLs', () => {
    const blockedUrls = [
      'http://127.0.0.1/admin',
      'http://169.254.169.254/latest/meta-data/',
      'https://localhost:4321/api/admin/offers',
      'http://10.0.0.5/internal-feed.csv',
      'http://172.16.0.10/feed.json',
      'http://192.168.1.1/config',
      'http://[::1]/secret',
      'http://2130706433/',
      'http://0x7f000001/',
      'https://user:pass@shop.example.com/feed.csv',
      'javascript:alert(1)',
      'file:///etc/passwd',
    ];

    for (const url of blockedUrls) {
      expect(() => assertSafePublicUrl(url), `Expected SSRF block on ${url}`).toThrow();
    }

    const safe = assertSafePublicUrl('https://shop.example.com/feeds/miners.csv');
    expect(safe.hostname).toBe('shop.example.com');
  });

  it('refuses HTTP redirects and oversized responses in safeExternalFetch', async () => {
    await expect(
      safeExternalFetch('https://shop.example.com/feed.csv', {
        fetchFn: async () =>
          new Response(null, {
            status: 302,
            headers: { Location: 'http://169.254.169.254/' },
          }),
      })
    ).rejects.toThrow(/REDIRECT_NOT_ALLOWED/);

    await expect(
      safeExternalFetch('https://shop.example.com/feed.csv', {
        maxBytes: 100,
        fetchFn: async () => new Response('x'.repeat(250), { status: 200 }),
      })
    ).rejects.toThrow(/RESPONSE_TOO_LARGE/);

    const okBody = await safeExternalFetch('https://shop.example.com/feed.csv', {
      maxBytes: 1024,
      fetchFn: async () => new Response('miner_id,url\n', { status: 200 }),
    });
    expect(okBody).toContain('miner_id');
  });

  it('enforces CSRF Origin and Sec-Fetch-Site checks cleanly', () => {
    const sameOriginReq = new Request('https://cryptominingdeals.com/api/merchant/offers', {
      method: 'POST',
      headers: { Origin: 'https://cryptominingdeals.com' },
    });
    expect(assertSameOrigin(sameOriginReq).ok).toBe(true);

    const crossOriginReq = new Request('https://cryptominingdeals.com/api/merchant/offers', {
      method: 'POST',
      headers: { Origin: 'https://evil-attacker.example' },
    });
    expect(assertSameOrigin(crossOriginReq).ok).toBe(false);

    const crossSiteFetchReq = new Request(
      'https://cryptominingdeals.com/api/merchant/offers',
      {
        method: 'POST',
        headers: { 'Sec-Fetch-Site': 'cross-site' },
      }
    );
    expect(assertSameOrigin(crossSiteFetchReq).ok).toBe(false);
  });

  it('rejects private/loopback offer URLs in MerchantOfferRowSchema', () => {
    const res = MerchantOfferRowSchema.safeParse({
      miner_id: 'bitmain-antminer-s21-pro-234th',
      url: 'http://169.254.169.254/latest/meta-data/',
      price_amount: 3500,
      currency: 'USD',
    });
    expect(res.success).toBe(false);
  });

  it('never trusts user-writable user_metadata for admin role checks and escapes JSON-LD < characters', () => {
    const authSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/lib/merchantAuth.ts'),
      'utf-8'
    );
    expect(authSrc).not.toContain('user_metadata?.role');

    const baseLayoutSrc = fs.readFileSync(
      path.join(process.cwd(), 'src/layouts/BaseLayout.astro'),
      'utf-8'
    );
    expect(baseLayoutSrc).toContain(".replace(/</g, '\\\\u003c')");
  });
});
