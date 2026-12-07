import type { APIRoute } from 'astro';
import { createSupabaseServiceClient } from '@/lib/supabase';
import {
  isRoleAllowed,
  resolveMerchantSession,
} from '@/lib/merchantAuth';
import { assertSameOrigin } from '@/lib/security';
import {
  generateVerificationToken,
  normalizeDomainHost,
  verifyDnsTxt,
  verifyDomainEmail,
  verifyWellKnownFile,
  type ClaimVerificationMethod,
} from '@/lib/domainVerification';

export const prerender = false;

interface ClaimRequestBody {
  action?: 'start' | 'check';
  vendorId?: string;
  method?: ClaimVerificationMethod;
  claimId?: string;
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
  if (!csrf.ok) return jsonRes({ ok: false, error: csrf.reason }, 403);

  const runtimeEnv = locals?.runtime?.env as Record<string, unknown> | undefined;
  const session = await resolveMerchantSession({ cookies, request, runtimeEnv });
  if (!session) {
    return jsonRes({ ok: false, error: 'UNAUTHORIZED' }, 401);
  }
  if (!session.merchant || !isRoleAllowed(session.role, ['merchant_owner', 'admin'])) {
    return jsonRes({ ok: false, error: 'FORBIDDEN_OWNER_OR_ADMIN_REQUIRED' }, 403);
  }

  let body: ClaimRequestBody;
  try {
    body = (await request.json()) as ClaimRequestBody;
  } catch {
    return jsonRes({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const serviceClient = createSupabaseServiceClient(runtimeEnv);

  if (body.action === 'start') {
    const vendorId = (body.vendorId ?? '').trim();
    const method = body.method;
    if (
      !vendorId ||
      (method !== 'dns_txt' && method !== 'well_known' && method !== 'domain_email')
    ) {
      return jsonRes({ ok: false, error: 'INVALID_CLAIM_PARAMETERS' }, 400);
    }

    const { data: vendor } = await serviceClient
      .from('vendors')
      .select('id, name, domain')
      .eq('id', vendorId)
      .maybeSingle();

    if (!vendor || !vendor.domain) {
      return jsonRes(
        { ok: false, error: 'VENDOR_NOT_FOUND_OR_MISSING_DOMAIN' },
        404
      );
    }

    const { data: existingOwner } = await serviceClient
      .from('merchant_accounts')
      .select('id')
      .eq('vendor_id', vendor.id)
      .neq('id', session.merchant.id)
      .maybeSingle();

    if (existingOwner) {
      return jsonRes(
        { ok: false, error: 'VENDOR_ALREADY_CLAIMED_BY_ANOTHER_ACCOUNT' },
        409
      );
    }

    const token = generateVerificationToken();
    const cleanDomain = normalizeDomainHost(vendor.domain);

    const { data: created, error: insertErr } = await session.userClient
      .from('merchant_claims')
      .insert({
        merchant_id: session.merchant.id,
        vendor_id: vendor.id,
        domain: cleanDomain,
        method,
        token,
        status: 'pending',
      })
      .select('id, vendor_id, domain, method, token, status, created_at')
      .single();

    if (insertErr || !created) {
      return jsonRes(
        { ok: false, error: insertErr?.message ?? 'CLAIM_CREATE_FAILED' },
        400
      );
    }

    return jsonRes({
      ok: true,
      claim: created,
      instructions:
        method === 'dns_txt'
          ? `Add TXT record "${token}" at _cmd-verification.${cleanDomain} (or root ${cleanDomain}).`
          : method === 'well_known'
          ? `Host "${token}" at https://${cleanDomain}/.well-known/cryptominingdeals-verification.txt`
          : `Confirm ownership using a verified @${cleanDomain} account email.`,
    });
  }

  if (body.action === 'check') {
    const claimId = (body.claimId ?? '').trim();
    if (!claimId) {
      return jsonRes({ ok: false, error: 'CLAIM_ID_REQUIRED' }, 400);
    }

    // Fetch via userClient so RLS enforces claim belongs strictly to session.merchant
    const { data: claim, error: claimErr } = await session.userClient
      .from('merchant_claims')
      .select('id, merchant_id, vendor_id, domain, method, token, status')
      .eq('id', claimId)
      .maybeSingle();

    if (claimErr || !claim) {
      return jsonRes({ ok: false, error: 'CLAIM_NOT_FOUND' }, 404);
    }

    let outcome;
    if (claim.method === 'dns_txt') {
      outcome = await verifyDnsTxt(claim.domain, claim.token);
    } else if (claim.method === 'well_known') {
      outcome = await verifyWellKnownFile(claim.domain, claim.token);
    } else {
      outcome = verifyDomainEmail(
        session.user.email,
        session.user.email_confirmed_at,
        claim.domain
      );
    }

    if (!outcome.verified) {
      return jsonRes(
        { ok: false, error: 'VERIFICATION_FAILED', details: outcome },
        422
      );
    }

    const nowIso = new Date().toISOString();
    await serviceClient
      .from('merchant_claims')
      .update({
        status: 'verified',
        verified_at: nowIso,
        proof_notes: outcome.matchedValue ?? 'verified',
        updated_at: nowIso,
      })
      .eq('id', claim.id);

    // Bind merchant account to claimed vendor (verification_status stays 'pending' until manual admin audit)
    const { error: bindErr } = await serviceClient
      .from('merchant_accounts')
      .update({ vendor_id: claim.vendor_id })
      .eq('id', session.merchant.id);

    if (bindErr) {
      return jsonRes({ ok: false, error: bindErr.message }, 409);
    }

    return jsonRes({
      ok: true,
      claimId: claim.id,
      vendorId: claim.vendor_id,
      status: 'verified',
      details: outcome,
    });
  }

  return jsonRes({ ok: false, error: 'UNSUPPORTED_ACTION' }, 400);
};
