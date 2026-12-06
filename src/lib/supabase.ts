import { createClient, type SupabaseClient } from '@supabase/supabase-js';

function readEnvValue(key: string, runtimeEnv?: Record<string, unknown>): string | undefined {
  const runtimeVal = runtimeEnv?.[key];
  if (typeof runtimeVal === 'string' && runtimeVal.trim().length > 0) {
    return runtimeVal.trim();
  }

  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    const metaVal = metaEnv?.[key];
    if (typeof metaVal === 'string' && metaVal.trim().length > 0) {
      return metaVal.trim();
    }
  } catch {
    // import.meta.env unavailable outside Vite/Astro
  }

  if (typeof process !== 'undefined') {
    const procVal = process.env?.[key];
    if (typeof procVal === 'string' && procVal.trim().length > 0) {
      return procVal.trim();
    }
  }

  return undefined;
}

export function resolveSupabaseUrl(runtimeEnv?: Record<string, unknown>): string | undefined {
  return (
    readEnvValue('SUPABASE_URL', runtimeEnv) ??
    readEnvValue('PUBLIC_SUPABASE_URL', runtimeEnv)
  );
}

export function resolveSupabaseAnonKey(runtimeEnv?: Record<string, unknown>): string | undefined {
  return readEnvValue('PUBLIC_SUPABASE_ANON_KEY', runtimeEnv);
}

export function assertSupabaseUrlConfigured(runtimeEnv?: Record<string, unknown>): string {
  const supabaseUrl = resolveSupabaseUrl(runtimeEnv);
  if (!supabaseUrl) {
    throw new Error(
      'Missing required environment variable: SUPABASE_URL (or PUBLIC_SUPABASE_URL) must be set. Application startup aborted.'
    );
  }
  return supabaseUrl;
}

export function createSupabaseClient(runtimeEnv?: Record<string, unknown>): SupabaseClient {
  const supabaseUrl = assertSupabaseUrlConfigured(runtimeEnv);
  const supabaseAnonKey = resolveSupabaseAnonKey(runtimeEnv);

  if (!supabaseAnonKey) {
    throw new Error(
      'Missing required environment variable: PUBLIC_SUPABASE_ANON_KEY must be set. Supabase client initialization aborted.'
    );
  }

  return createClient(supabaseUrl, supabaseAnonKey);
}

export function createSupabaseServiceClient(runtimeEnv?: Record<string, unknown>): SupabaseClient {
  const supabaseUrl = assertSupabaseUrlConfigured(runtimeEnv);
  const serviceRoleKey = readEnvValue('SUPABASE_SERVICE_ROLE_KEY', runtimeEnv);

  if (!serviceRoleKey) {
    throw new Error(
      'Missing required environment variable: SUPABASE_SERVICE_ROLE_KEY must be set for admin/write operations.'
    );
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false },
  });
}

let cachedClient: SupabaseClient | null = null;

function getDefaultSupabaseClient(): SupabaseClient {
  if (!cachedClient) {
    cachedClient = createSupabaseClient();
  }
  return cachedClient;
}

export const supabase: SupabaseClient = new Proxy({} as SupabaseClient, {
  get(_target, prop, receiver) {
    const client = getDefaultSupabaseClient();
    const value = Reflect.get(client, prop, receiver);
    return typeof value === 'function' ? value.bind(client) : value;
  },
});
