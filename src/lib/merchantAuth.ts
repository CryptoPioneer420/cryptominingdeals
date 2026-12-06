import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type { AstroCookies } from 'astro';
import {
  assertSupabaseUrlConfigured,
  resolveSupabaseAnonKey,
  createSupabaseClient,
  createSupabaseServiceClient,
} from '@/lib/supabase';

export const MERCHANT_ACCESS_COOKIE = 'cmd_sb_access_token';
export const MERCHANT_REFRESH_COOKIE = 'cmd_sb_refresh_token';

export type MerchantRole = 'merchant_owner' | 'merchant_staff' | 'admin';

export interface MerchantAccountRecord {
  id: string;
  user_id: string | null;
  vendor_id: string | null;
  company_name: string;
  company_website: string | null;
  country: string | null;
  contact_email: string | null;
  verification_status: 'pending' | 'verified' | 'rejected' | 'suspended';
  verified_at: string | null;
  legal_representative: string | null;
  registration_number: string | null;
  registration_doc_path: string | null;
  feed_url: string | null;
  feed_format: 'csv' | 'json' | null;
  feed_enabled: boolean;
  scraping_disabled: boolean;
}

export interface MerchantSession {
  user: User;
  role: MerchantRole;
  merchant: MerchantAccountRecord | null;
  accessToken: string;
  userClient: SupabaseClient;
}

export function createUserScopedSupabaseClient(
  accessToken: string,
  runtimeEnv?: Record<string, unknown>
): SupabaseClient {
  const url = assertSupabaseUrlConfigured(runtimeEnv);
  const anonKey = resolveSupabaseAnonKey(runtimeEnv);
  if (!anonKey) {
    throw new Error('Missing required environment variable: PUBLIC_SUPABASE_ANON_KEY');
  }
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
  });
}

export function extractAccessToken(
  cookies: AstroCookies,
  request: Request
): string | null {
  const cookieToken = cookies.get(MERCHANT_ACCESS_COOKIE)?.value?.trim();
  if (cookieToken) return cookieToken;

  const authHeader = request.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const raw = authHeader.slice(7).trim();
    if (raw) return raw;
  }
  return null;
}

export function setAuthCookies(
  cookies: AstroCookies,
  requestUrl: string,
  accessToken: string,
  refreshToken?: string | null
): void {
  const isHttps = (() => {
    try {
      return new URL(requestUrl).protocol === 'https:';
    } catch {
      return true;
    }
  })();

  cookies.set(MERCHANT_ACCESS_COOKIE, accessToken, {
    path: '/',
    httpOnly: true,
    secure: isHttps,
    sameSite: 'lax',
    maxAge: 60 * 60,
  });

  if (refreshToken) {
    cookies.set(MERCHANT_REFRESH_COOKIE, refreshToken, {
      path: '/',
      httpOnly: true,
      secure: isHttps,
      sameSite: 'lax',
      maxAge: 60 * 60 * 24 * 7,
    });
  }
}

export function clearAuthCookies(cookies: AstroCookies): void {
  cookies.delete(MERCHANT_ACCESS_COOKIE, { path: '/' });
  cookies.delete(MERCHANT_REFRESH_COOKIE, { path: '/' });
}

export async function resolveMerchantSession(opts: {
  cookies: AstroCookies;
  request: Request;
  runtimeEnv?: Record<string, unknown>;
}): Promise<MerchantSession | null> {
  const token = extractAccessToken(opts.cookies, opts.request);
  if (!token) return null;

  const authClient = createSupabaseClient(opts.runtimeEnv);
  const { data: userData, error: userErr } = await authClient.auth.getUser(token);
  if (userErr || !userData?.user) {
    return null;
  }

  const user = userData.user;
  const userClient = createUserScopedSupabaseClient(token, opts.runtimeEnv);
  const adminClient = createSupabaseServiceClient(opts.runtimeEnv);

  // Security: strictly trust server-controlled app_metadata (never user-writable user_metadata)
  const isGlobalAdmin = user.app_metadata?.role === 'admin';

  // First check direct ownership of a merchant_accounts record
  const { data: ownedMerchant } = await adminClient
    .from('merchant_accounts')
    .select(
      'id, user_id, vendor_id, company_name, company_website, country, contact_email, verification_status, verified_at, legal_representative, registration_number, registration_doc_path, feed_url, feed_format, feed_enabled, scraping_disabled'
    )
    .eq('user_id', user.id)
    .maybeSingle();

  if (ownedMerchant) {
    return {
      user,
      role: isGlobalAdmin ? 'admin' : 'merchant_owner',
      merchant: ownedMerchant as MerchantAccountRecord,
      accessToken: token,
      userClient,
    };
  }

  // Otherwise check merchant_team_members membership
  const { data: teamMembership } = await adminClient
    .from('merchant_team_members')
    .select('merchant_id, role')
    .eq('user_id', user.id)
    .limit(1)
    .maybeSingle();

  let teamMerchant: MerchantAccountRecord | null = null;
  if (teamMembership?.merchant_id) {
    const { data: mRow } = await adminClient
      .from('merchant_accounts')
      .select(
        'id, user_id, vendor_id, company_name, company_website, country, contact_email, verification_status, verified_at, legal_representative, registration_number, registration_doc_path, feed_url, feed_format, feed_enabled, scraping_disabled'
      )
      .eq('id', teamMembership.merchant_id)
      .maybeSingle();
    teamMerchant = (mRow as MerchantAccountRecord | null) ?? null;
  }

  let role: MerchantRole = 'merchant_staff';
  if (isGlobalAdmin || teamMembership?.role === 'admin') {
    role = 'admin';
  } else if (teamMembership?.role === 'merchant_owner') {
    role = 'merchant_owner';
  }

  return {
    user,
    role,
    merchant: teamMerchant,
    accessToken: token,
    userClient,
  };
}

export function isRoleAllowed(
  role: MerchantRole,
  allowed: readonly MerchantRole[]
): boolean {
  return allowed.includes(role);
}
