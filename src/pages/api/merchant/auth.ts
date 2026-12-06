import type { APIRoute } from 'astro';
import {
  createSupabaseClient,
  createSupabaseServiceClient,
} from '@/lib/supabase';
import {
  setAuthCookies,
  clearAuthCookies,
} from '@/lib/merchantAuth';
import { assertSameOrigin } from '@/lib/security';

export const prerender = false;

interface MerchantAuthRequest {
  action?: 'register' | 'login' | 'logout' | 'reset_password';
  email?: string;
  password?: string;
  companyName?: string;
  website?: string;
  country?: string;
}

function jsonRes(payload: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
    },
  });
}

export const POST: APIRoute = async ({ request, cookies, locals }) => {
  const csrf = assertSameOrigin(request);
  if (!csrf.ok) {
    return jsonRes({ ok: false, error: csrf.reason }, 403);
  }

  let body: MerchantAuthRequest;
  try {
    body = (await request.json()) as MerchantAuthRequest;
  } catch {
    return jsonRes({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const runtimeEnv = locals?.runtime?.env as Record<string, unknown> | undefined;
  const action = body.action;

  if (action === 'logout') {
    clearAuthCookies(cookies);
    return jsonRes({ ok: true, action: 'logout' });
  }

  const email = (body.email ?? '').trim().toLowerCase();
  if (!email || !email.includes('@')) {
    return jsonRes({ ok: false, error: 'VALID_EMAIL_REQUIRED' }, 400);
  }

  const origin = new URL(request.url).origin;
  const supabase = createSupabaseClient(runtimeEnv);

  if (action === 'reset_password') {
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/merchant/reset-password`,
    });
    return jsonRes({
      ok: true,
      action: 'reset_password',
      message: 'If an account matches this email, a reset link has been dispatched.',
    });
  }

  const password = body.password ?? '';
  if (password.length < 8) {
    return jsonRes(
      { ok: false, error: 'PASSWORD_MIN_8_CHARS' },
      400
    );
  }

  if (action === 'register') {
    const companyName = (body.companyName ?? '').trim();
    if (!companyName || companyName.length < 2) {
      return jsonRes({ ok: false, error: 'COMPANY_NAME_REQUIRED' }, 400);
    }

    const serviceClient = createSupabaseServiceClient(runtimeEnv);
    const { data: existingCompany } = await serviceClient
      .from('merchant_accounts')
      .select('id')
      .eq('company_name', companyName)
      .maybeSingle();

    if (existingCompany) {
      return jsonRes({ ok: false, error: 'COMPANY_ALREADY_REGISTERED' }, 409);
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${origin}/merchant/login?verified=1`,
        data: {
          company_name: companyName,
        },
      },
    });

    if (error || !data.user) {
      return jsonRes(
        { ok: false, error: 'REGISTRATION_FAILED' },
        400
      );
    }

    const { error: merchantErr } = await serviceClient.from('merchant_accounts').upsert(
      {
        user_id: data.user.id,
        company_name: companyName,
        company_website: body.website?.trim() || null,
        country: body.country?.trim() || null,
        contact_email: email,
        verification_status: 'pending',
      },
      { onConflict: 'user_id' }
    );

    if (merchantErr) {
      return jsonRes({ ok: false, error: merchantErr.message }, 400);
    }

    if (data.session?.access_token) {
      setAuthCookies(
        cookies,
        request.url,
        data.session.access_token,
        data.session.refresh_token
      );
    }

    return jsonRes({
      ok: true,
      action: 'register',
      requiresEmailVerification: !data.session,
      userId: data.user.id,
    });
  }

  if (action === 'login') {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.session || !data.user) {
      return jsonRes(
        { ok: false, error: 'INVALID_CREDENTIALS' },
        401
      );
    }

    setAuthCookies(
      cookies,
      request.url,
      data.session.access_token,
      data.session.refresh_token
    );

    return jsonRes({
      ok: true,
      action: 'login',
      redirectTo: '/merchant/dashboard',
    });
  }

  return jsonRes({ ok: false, error: 'UNSUPPORTED_ACTION' }, 400);
};
