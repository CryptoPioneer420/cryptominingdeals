import { defineMiddleware } from 'astro:middleware';
import {
  isProductionRelease,
  ADMIN_PREVIEW_COOKIE_NAME,
  ADMIN_PREVIEW_COOKIE_MAX_AGE_SEC,
  evaluateAdminPreviewRequest,
} from '@/config/gates';
import { assertSupabaseUrlConfigured } from '@/lib/supabase';

function buildContentSecurityPolicy(supabaseUrl: string): string {
  let supabaseOrigin = '';
  try {
    supabaseOrigin = new URL(supabaseUrl).origin;
  } catch (err) {
    console.error('[middleware] Invalid SUPABASE_URL for CSP:', err);
  }

  const connectSources = ["'self'", supabaseOrigin].filter(Boolean).join(' ');

  return [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    "img-src 'self' data: https://res.cloudinary.com",
    `connect-src ${connectSources}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ');
}

export const onRequest = defineMiddleware(async (context, next) => {
  const runtimeEnv = context.locals.runtime?.env as Record<string, unknown> | undefined;
  const supabaseUrl = assertSupabaseUrlConfigured(runtimeEnv);

  const existingCookieVal = context.cookies.get(ADMIN_PREVIEW_COOKIE_NAME)?.value ?? null;
  const cookieHeader = context.request.headers.get('cookie');

  const previewEval = evaluateAdminPreviewRequest({
    requestUrl: context.request.url,
    cookieHeader,
    cookieValue: existingCookieVal,
    runtimeEnv,
  });

  context.locals.isAdminPreview = previewEval.isAdminPreview;

  if (previewEval.shouldSetCookie) {
    context.cookies.set(ADMIN_PREVIEW_COOKIE_NAME, '1', {
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      maxAge: ADMIN_PREVIEW_COOKIE_MAX_AGE_SEC,
    });
  }

  const response = await next();

  response.headers.set('Content-Security-Policy', buildContentSecurityPolicy(supabaseUrl));
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

  const isProdRelease = isProductionRelease(runtimeEnv);
  const pathname = context.url.pathname;
  const isPrivateRoute =
    pathname.startsWith('/admin') ||
    pathname.startsWith('/merchant') ||
    pathname.startsWith('/go/') ||
    pathname.startsWith('/api/');

  // Keep X-Robots-Tag strict on staging (PRODUCTION_RELEASE=false), admin preview, and private endpoints
  if (!isProdRelease || previewEval.isAdminPreview || isPrivateRoute) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return response;
});
