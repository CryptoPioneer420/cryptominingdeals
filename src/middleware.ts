import { defineMiddleware } from 'astro:middleware';
import {
  PUBLIC_LIVE_PUBLISH,
  ADMIN_PREVIEW_COOKIE_NAME,
  evaluateAdminPreviewRequest,
} from '@/config/gates';

export const onRequest = defineMiddleware(async (context, next) => {
  const existingCookieVal = context.cookies.get(ADMIN_PREVIEW_COOKIE_NAME)?.value ?? null;
  const cookieHeader = context.request.headers.get('cookie');

  const previewEval = evaluateAdminPreviewRequest({
    requestUrl: context.request.url,
    cookieHeader,
    cookieValue: existingCookieVal,
  });

  context.locals.isAdminPreview = previewEval.isAdminPreview;

  if (previewEval.shouldSetCookie) {
    context.cookies.set(ADMIN_PREVIEW_COOKIE_NAME, '1', {
      path: '/',
      httpOnly: true,
      sameSite: 'strict',
    });
  }

  const response = await next();

  // Even in Admin-Preview mode, X-Robots-Tag: noindex, nofollow remains 100% active while PUBLIC_LIVE_PUBLISH is false!
  if (!PUBLIC_LIVE_PUBLISH || previewEval.isAdminPreview) {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }

  return response;
});
