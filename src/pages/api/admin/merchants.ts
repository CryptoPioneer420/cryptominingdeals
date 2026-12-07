import type { APIRoute } from 'astro';
import { createSupabaseServiceClient } from '@/lib/supabase';
import { clearCatalogCaches } from '@/lib/catalog';
import { assertSameOrigin } from '@/lib/security';

export const prerender = false;

interface AdminMerchantAction {
  action?:
    | 'approve_claim'
    | 'reject_claim'
    | 'approve_verification'
    | 'reject_verification'
    | 'moderate_offer'
    | 'set_vendor_status';
  claimId?: string;
  verificationId?: string;
  offerId?: string;
  vendorId?: string;
  isActive?: boolean;
  status?: 'listed' | 'verified' | 'paused' | 'blocked';
  notes?: string;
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

export const POST: APIRoute = async ({ request, locals }) => {
  const csrf = assertSameOrigin(request);
  if (!csrf.ok) return jsonRes({ ok: false, error: csrf.reason }, 403);

  if (!locals?.isAdminPreview) {
    return jsonRes({ ok: false, error: 'FORBIDDEN' }, 403);
  }

  let body: AdminMerchantAction;
  try {
    body = (await request.json()) as AdminMerchantAction;
  } catch {
    return jsonRes({ ok: false, error: 'INVALID_JSON' }, 400);
  }

  const runtimeEnv = locals?.runtime?.env as Record<string, unknown> | undefined;
  const supabase = createSupabaseServiceClient(runtimeEnv);
  const nowIso = new Date().toISOString();

  if (body.action === 'approve_claim' || body.action === 'reject_claim') {
    const claimId = body.claimId?.trim() ?? '';
    if (!claimId) return jsonRes({ ok: false, error: 'CLAIM_ID_REQUIRED' }, 400);

    const { data: claim } = await supabase
      .from('merchant_claims')
      .select('id, merchant_id, vendor_id')
      .eq('id', claimId)
      .maybeSingle();
    if (!claim) return jsonRes({ ok: false, error: 'CLAIM_NOT_FOUND' }, 404);

    if (body.action === 'approve_claim') {
      await supabase
        .from('merchant_claims')
        .update({ status: 'approved', reviewed_at: nowIso, reviewed_by: 'admin_preview' })
        .eq('id', claimId);
      await supabase
        .from('merchant_accounts')
        .update({ vendor_id: claim.vendor_id })
        .eq('id', claim.merchant_id);
    } else {
      await supabase
        .from('merchant_claims')
        .update({ status: 'rejected', reviewed_at: nowIso, reviewed_by: 'admin_preview' })
        .eq('id', claimId);
    }
    return jsonRes({ ok: true, action: body.action, claimId });
  }

  if (body.action === 'approve_verification' || body.action === 'reject_verification') {
    const verificationId = body.verificationId?.trim() ?? '';
    if (!verificationId) {
      return jsonRes({ ok: false, error: 'VERIFICATION_ID_REQUIRED' }, 400);
    }

    const { data: ver } = await supabase
      .from('merchant_verifications')
      .select('id, merchant_id, vendor_id')
      .eq('id', verificationId)
      .maybeSingle();
    if (!ver) return jsonRes({ ok: false, error: 'VERIFICATION_NOT_FOUND' }, 404);

    if (body.action === 'approve_verification') {
      await supabase
        .from('merchant_verifications')
        .update({
          status: 'approved',
          admin_notes: body.notes?.trim() || null,
          reviewed_at: nowIso,
          reviewed_by: 'admin_preview',
        })
        .eq('id', verificationId);

      await supabase
        .from('merchant_accounts')
        .update({
          verification_status: 'verified',
          verified_at: nowIso,
          trust_status: 'legit',
          badge_key: 'legit',
        })
        .eq('id', ver.merchant_id);

      const { data: acct } = await supabase
        .from('merchant_accounts')
        .select('vendor_id')
        .eq('id', ver.merchant_id)
        .maybeSingle();

      const targetVendorId = acct?.vendor_id ?? ver.vendor_id;
      if (targetVendorId) {
        await supabase
          .from('vendors')
          .update({
            status: 'verified',
            verified_at: nowIso,
            updated_at: nowIso,
          })
          .eq('id', targetVendorId);
      }
      clearCatalogCaches();
    } else {
      await supabase
        .from('merchant_verifications')
        .update({
          status: 'rejected',
          admin_notes: body.notes?.trim() || null,
          reviewed_at: nowIso,
          reviewed_by: 'admin_preview',
        })
        .eq('id', verificationId);

      await supabase
        .from('merchant_accounts')
        .update({ verification_status: 'rejected' })
        .eq('id', ver.merchant_id);
    }
    return jsonRes({ ok: true, action: body.action, verificationId });
  }

  if (body.action === 'moderate_offer') {
    const offerId = body.offerId?.trim() ?? '';
    if (!offerId || typeof body.isActive !== 'boolean') {
      return jsonRes({ ok: false, error: 'OFFER_ID_AND_IS_ACTIVE_REQUIRED' }, 400);
    }
    const { error } = await supabase
      .from('vendor_offers')
      .update({ is_active: body.isActive })
      .eq('id', offerId);
    if (error) return jsonRes({ ok: false, error: error.message }, 400);
    clearCatalogCaches();
    return jsonRes({ ok: true, offerId, isActive: body.isActive });
  }

  if (body.action === 'set_vendor_status') {
    const vendorId = body.vendorId?.trim() ?? '';
    const status = body.status;
    if (
      !vendorId ||
      (status !== 'listed' && status !== 'verified' && status !== 'paused' && status !== 'blocked')
    ) {
      return jsonRes({ ok: false, error: 'INVALID_VENDOR_STATUS' }, 400);
    }
    const { error } = await supabase
      .from('vendors')
      .update({ status, updated_at: nowIso })
      .eq('id', vendorId);
    if (error) return jsonRes({ ok: false, error: error.message }, 400);
    clearCatalogCaches();
    return jsonRes({ ok: true, vendorId, status });
  }

  return jsonRes({ ok: false, error: 'UNSUPPORTED_ACTION' }, 400);
};
