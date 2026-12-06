/// <reference path="../.astro/types.d.ts" />
import type { Runtime } from '@astrojs/cloudflare';

interface AppEnv {
  PUBLIC_SUPABASE_URL?: string;
  PUBLIC_SUPABASE_ANON_KEY?: string;
  PUBLIC_CLOUDINARY_CLOUD_NAME?: string;
  PUBLIC_APP_URL?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  ADMIN_PREVIEW_SECRET?: string;
  PRODUCTION_RELEASE?: string;
  PUBLIC_LIVE_PUBLISH?: string;
  PUBLIC_RENDER_VENDOR_LABELS?: string;
  LICENSE_GATE?: string;
  WIDE_SEMANTICS_GATE?: string;
  ORACLE_POLLING_MODE?: string;
  [key: string]: unknown;
}

declare global {
  namespace App {
    interface Locals extends Runtime<AppEnv> {
      isAdminPreview?: boolean;
    }
  }
}

export {};
