import type { APIRoute } from 'astro';
import { createSupabaseServiceClient } from '@/lib/supabase';
import { isRoleAllowed, resolveMerchantSession } from '@/lib/merchantAuth';
import { assertSameOrigin } from '@/lib/security';

export const prerender = false;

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

async function computeSha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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

  let legalEntityName = '';
  let country = '';
  let legalRepresentative = '';
  let registrationNumber = '';
  let docName = '';
  let docMime = 'application/octet-stream';
  let docSize = 0;
  let docSha256: string | null = null;

  const contentType = request.headers.get('content-type') ?? '';
  if (contentType.includes('multipart/form-data')) {
    const form = await request.formData();
    legalEntityName = String(form.get('legalEntityName') ?? '').trim();
    country = String(form.get('country') ?? '').trim();
    legalRepresentative = String(form.get('legalRepresentative') ?? '').trim();
    registrationNumber = String(form.get('registrationNumber') ?? '').trim();

    const uploaded = form.get('registrationDoc');
    if (uploaded instanceof File && uploaded.size > 0) {
      if (uploaded.size > 5 * 1024 * 1024) {
        return jsonRes({ ok: false, error: 'DOCUMENT_TOO_LARGE_MAX_5MB' }, 400);
      }
      docName = uploaded.name || 'business-registration.pdf';
      docMime = uploaded.type || 'application/pdf';
      docSize = uploaded.size;
      docSha256 = await computeSha256Hex(await uploaded.arrayBuffer());
    }
  } else {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonRes({ ok: false, error: 'INVALID_BODY' }, 400);
    }
    legalEntityName = String(body.legalEntityName ?? '').trim();
    country = String(body.country ?? '').trim();
    legalRepresentative = String(body.legalRepresentative ?? '').trim();
    registrationNumber = String(body.registrationNumber ?? '').trim();
    docName = String(body.registrationDocName ?? '').trim();
    docMime = String(body.registrationDocMime ?? 'application/pdf').trim();
    docSize = Number(body.registrationDocSize ?? 0) || 0;
    docSha256 =
      typeof body.registrationDocSha256 === 'string' && body.registrationDocSha256.trim()
        ? body.registrationDocSha256.trim()
        : null;
  }

  if (
    legalEntityName.length < 2 ||
    country.length < 2 ||
    legalRepresentative.length < 2 ||
    registrationNumber.length < 2 ||
    docName.length < 2
  ) {
    return jsonRes(
      { ok: false, error: 'ALL_VERIFICATION_FIELDS_AND_DOC_REQUIRED' },
      400
    );
  }

  // User-scoped RLS insert guarantees merchant_id belongs to session owner
  const { data: submission, error: insertErr } = await session.userClient
    .from('merchant_verifications')
    .insert({
      merchant_id: session.merchant.id,
      vendor_id: session.merchant.vendor_id,
      legal_entity_name: legalEntityName,
      country,
      legal_representative: legalRepresentative,
      registration_number: registrationNumber,
      registration_doc_name: docName,
      registration_doc_mime: docMime,
      registration_doc_size: docSize,
      registration_doc_sha256: docSha256,
      status: 'pending',
    })
    .select('id, status, submitted_at')
    .single();

  if (insertErr || !submission) {
    return jsonRes(
      { ok: false, error: insertErr?.message ?? 'VERIFICATION_SUBMIT_FAILED' },
      400
    );
  }

  const serviceClient = createSupabaseServiceClient(runtimeEnv);
  await serviceClient
    .from('merchant_accounts')
    .update({
      company_name: legalEntityName,
      country,
      legal_representative: legalRepresentative,
      registration_number: registrationNumber,
      registration_doc_path: `uploaded://${submission.id}/${docName}`,
    })
    .eq('id', session.merchant.id);

  return jsonRes({
    ok: true,
    verification: submission,
  });
};
