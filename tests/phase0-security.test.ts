import { describe, it, expect } from 'vitest';
import {
  evaluateAdminPreviewRequest,
  getAdminPreviewSecret,
  timingSafeEqualString,
} from '../src/config/gates';
import {
  assertSupabaseUrlConfigured,
  createSupabaseClient,
} from '../src/lib/supabase';

describe('Phase 0 Security Hardening', () => {
  describe('1. Admin-Preview Fail-Closed & Constant-Time Comparison', () => {
    it('returns null when ADMIN_PREVIEW_SECRET is not configured in runtime or env', () => {
      const orig = process.env.ADMIN_PREVIEW_SECRET;
      delete process.env.ADMIN_PREVIEW_SECRET;
      try {
        expect(getAdminPreviewSecret({})).toBeNull();
      } finally {
        if (orig !== undefined) {
          process.env.ADMIN_PREVIEW_SECRET = orig;
        }
      }
    });

    it('disables Admin-Preview (even when cookie is present) when secret is missing', () => {
      const res = evaluateAdminPreviewRequest({
        requestUrl: 'https://cryptominingdeals.com/?admin_preview=cmd-local-audit-2026',
        cookieHeader: 'cmd_admin_preview=1',
        cookieValue: '1',
        configuredSecret: null,
      });

      expect(res.isAdminPreview).toBe(false);
      expect(res.shouldSetCookie).toBe(false);
      expect(res.setCookieHeaderValue).toBeNull();
      expect(res.robotsTagHeader).toBe('noindex, nofollow');
    });

    it('compares secrets with timingSafeEqualString across equal and unequal lengths', () => {
      expect(timingSafeEqualString('alpha-secret-123', 'alpha-secret-123')).toBe(true);
      expect(timingSafeEqualString('alpha-secret-123', 'alpha-secret-124')).toBe(false);
      expect(timingSafeEqualString('alpha-secret-123', 'alpha-secret')).toBe(false);
      expect(timingSafeEqualString('', '')).toBe(true);
      expect(timingSafeEqualString('a', '')).toBe(false);
    });
  });

  describe('2. Supabase Fail-Fast Configuration', () => {
    it('throws clear error instead of falling back to placeholder.supabase.co when SUPABASE_URL is missing', () => {
      const origUrl = process.env.SUPABASE_URL;
      const origPubUrl = process.env.PUBLIC_SUPABASE_URL;
      delete process.env.SUPABASE_URL;
      delete process.env.PUBLIC_SUPABASE_URL;
      try {
        expect(() => assertSupabaseUrlConfigured({})).toThrow(
          /Missing required environment variable: SUPABASE_URL/
        );
        expect(() => createSupabaseClient({})).toThrow(
          /Missing required environment variable: SUPABASE_URL/
        );
      } finally {
        if (origUrl !== undefined) process.env.SUPABASE_URL = origUrl;
        if (origPubUrl !== undefined) process.env.PUBLIC_SUPABASE_URL = origPubUrl;
      }
    });

    it('throws clear error when PUBLIC_SUPABASE_ANON_KEY is missing', () => {
      const origAnon = process.env.PUBLIC_SUPABASE_ANON_KEY;
      delete process.env.PUBLIC_SUPABASE_ANON_KEY;
      try {
        expect(() =>
          createSupabaseClient({ SUPABASE_URL: 'https://example.supabase.co' })
        ).toThrow(/Missing required environment variable: PUBLIC_SUPABASE_ANON_KEY/);
      } finally {
        if (origAnon !== undefined) process.env.PUBLIC_SUPABASE_ANON_KEY = origAnon;
      }
    });
  });
});
