import { describe, expect, it } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';
import {
  generateVerificationToken,
  verifyDnsTxt,
  verifyDomainEmail,
  verifyWellKnownFile,
} from '@/lib/domainVerification';
import { parseAndValidateMerchantFeed } from '@/lib/merchantFeed';

dotenv.config({ path: '.env.local' });
dotenv.config();

const supabaseUrl = process.env.SUPABASE_URL || process.env.PUBLIC_SUPABASE_URL || '';
const anonKey = process.env.PUBLIC_SUPABASE_ANON_KEY || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const hasSupabaseService = Boolean(supabaseUrl && anonKey && serviceRoleKey);

describe('Phase 7 — Domain Verification & Mixed CSV/JSON Feed Importer', () => {
  it('verifies domain ownership via DNS-TXT, .well-known file, and confirmed domain email', async () => {
    const token = generateVerificationToken();
    expect(token.startsWith('cmd-verify=')).toBe(true);

    const mockDoh = async (input: string | URL) => {
      const url = String(input);
      if (url.includes('_cmd-verification.example-miner.com')) {
        return new Response(
          JSON.stringify({
            Status: 0,
            Answer: [{ type: 16, data: `"${token}"` }],
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ Status: 3 }), { status: 200 });
    };

    const dnsOk = await verifyDnsTxt('example-miner.com', token, mockDoh);
    expect(dnsOk.verified).toBe(true);
    expect(dnsOk.matchedValue).toContain(token);

    const dnsFail = await verifyDnsTxt('example-miner.com', 'cmd-verify=wrong', mockDoh);
    expect(dnsFail.verified).toBe(false);

    const wkOk = await verifyWellKnownFile('example-miner.com', token, async () =>
      new Response(token, { status: 200 })
    );
    expect(wkOk.verified).toBe(true);

    expect(
      verifyDomainEmail('ops@example-miner.com', '2026-12-06T20:00:00Z', 'example-miner.com').verified
    ).toBe(true);
    expect(
      verifyDomainEmail('ops@gmail.com', '2026-12-06T20:00:00Z', 'example-miner.com').verified
    ).toBe(false);
    expect(
      verifyDomainEmail('ops@example-miner.com', null, 'example-miner.com').verified
    ).toBe(false);
  });

  it('imports valid feed rows while returning exact per-row errors for invalid/outlier rows', () => {
    const csv = [
      'miner_id,url,price_amount,currency,price_basis,condition,stock,incoterm,ships_from_country',
      'bitmain-antminer-s21-pro-234th,https://shop.example.com/s21-pro,2200,USD,excl_tax,new,in_stock,EXW,DE',
      'bitmain-antminer-s21-pro-234th,not-a-valid-url,-50,USD,excl_tax,new,in_stock,EXW,DE',
      'bitmain-antminer-l9-17gh,https://shop.example.com/l9,1800,USD,excl_tax,new,in_stock,DDP,DE',
      'unknown-fake-miner-id,https://shop.example.com/fake,999,USD,excl_tax,new,in_stock,EXW,DE',
      'bitmain-antminer-s21-pro-234th,https://shop.example.com/too-cheap,100,USD,excl_tax,new,in_stock,EXW,DE',
    ].join('\n');

    const res = parseAndValidateMerchantFeed({
      content: csv,
      format: 'csv',
      validMinerIds: new Set([
        'bitmain-antminer-s21-pro-234th',
        'bitmain-antminer-l9-17gh',
      ]),
      peerPricesUsdByMiner: new Map([
        ['bitmain-antminer-s21-pro-234th', [2000, 2100]],
        ['bitmain-antminer-l9-17gh', [1700, 1900]],
      ]),
      fxRates: { USD: 1, EUR: 0.92 },
    });

    expect(res.totalRows).toBe(5);
    expect(res.validRows).toHaveLength(2);
    expect(res.validRows.map((r) => r.miner_id)).toEqual([
      'bitmain-antminer-s21-pro-234th',
      'bitmain-antminer-l9-17gh',
    ]);
    expect(res.rowErrors).toHaveLength(3);
    expect(res.rowErrors.map((e) => e.row)).toEqual([3, 5, 6]);
    expect(res.rowErrors[2].error).toContain('outlier_below_20pct');
  });
});

describe.skipIf(!hasSupabaseService)('Phase 7 — Live Supabase RLS Merchant Isolation (Merchant A vs B)', () => {
  it('strictly prevents Merchant A from reading or mutating Merchant B data and blocks self-verification escalation', async () => {
    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const ts = Date.now();
    const emailA = `merchant-a-${ts}@example.test`;
    const emailB = `merchant-b-${ts}@example.test`;
    const password = `Str0ngPass!${ts}`;
    const vendorIdA = `rls-test-vendor-a-${ts}`;
    const vendorIdB = `rls-test-vendor-b-${ts}`;

    let userIdA: string | null = null;
    let userIdB: string | null = null;

    try {
      const { data: uA, error: uAErr } = await admin.auth.admin.createUser({
        email: emailA,
        password,
        email_confirm: true,
      });
      expect(uAErr).toBeNull();
      userIdA = uA.user!.id;

      const { data: uB, error: uBErr } = await admin.auth.admin.createUser({
        email: emailB,
        password,
        email_confirm: true,
      });
      expect(uBErr).toBeNull();
      userIdB = uB.user!.id;

      await admin.from('vendors').insert([
        { id: vendorIdA, name: `Test Vendor A ${ts}`, domain: `a-${ts}.example.test`, status: 'listed' },
        { id: vendorIdB, name: `Test Vendor B ${ts}`, domain: `b-${ts}.example.test`, status: 'listed' },
      ]);

      const { data: maRows, error: maErr } = await admin
        .from('merchant_accounts')
        .insert([
          { user_id: userIdA, vendor_id: vendorIdA, company_name: `Company A ${ts}`, contact_email: emailA },
          { user_id: userIdB, vendor_id: vendorIdB, company_name: `Company B ${ts}`, contact_email: emailB },
        ])
        .select('id, user_id');
      expect(maErr).toBeNull();
      const acctA = maRows!.find((r) => r.user_id === userIdA)!.id;
      const acctB = maRows!.find((r) => r.user_id === userIdB)!.id;

      // Seed Merchant B rows (merchant_offers, active & inactive vendor_offers, claim, outbound_click)
      await admin.from('merchant_offers').insert({
        merchant_id: acctB,
        miner_id: 'bitmain-antminer-s21-pro-234th',
        price: 3500,
        currency: 'USD',
        offer_url: `https://b-${ts}.example.test/s21-pro`,
        is_active: true,
      });

      const { data: voB } = await admin
        .from('vendor_offers')
        .insert([
          {
            vendor_id: vendorIdB,
            miner_id: 'bitmain-antminer-s21-pro-234th',
            url: `https://b-${ts}.example.test/active-s21`,
            price_amount: 3500,
            currency: 'USD',
            scraped_at: new Date().toISOString(),
            source: 'manual',
            is_active: true,
          },
          {
            vendor_id: vendorIdB,
            miner_id: 'bitmain-antminer-l9-17gh',
            url: `https://b-${ts}.example.test/inactive-l9`,
            price_amount: 1900,
            currency: 'USD',
            scraped_at: new Date().toISOString(),
            source: 'manual',
            is_active: false,
          },
        ])
        .select('id, is_active');
      const activeOfferBId = voB!.find((r) => r.is_active)!.id;

      await admin.from('outbound_clicks').insert({
        offer_id: activeOfferBId,
        country: 'DE',
        referrer_path: '/miners/bitmain/s21-pro',
      });

      await admin.from('merchant_claims').insert({
        merchant_id: acctB,
        vendor_id: vendorIdB,
        domain: `b-${ts}.example.test`,
        method: 'dns_txt',
        token: 'cmd-verify=secretb',
        status: 'pending',
      });

      // Sign in as Merchant A using public anon client -> strict JWT + Postgres RLS!
      const clientA = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { error: signErr } = await clientA.auth.signInWithPassword({
        email: emailA,
        password,
      });
      expect(signErr).toBeNull();

      // 1. Merchant A cannot read Merchant B's merchant_offers
      const { data: readOffersB } = await clientA
        .from('merchant_offers')
        .select('*')
        .eq('merchant_id', acctB);
      expect(readOffersB).toEqual([]);

      // 2. Merchant A cannot insert or mutate Merchant B's merchant_offers
      const { error: mutMerchantOfferErr } = await clientA.from('merchant_offers').insert({
        merchant_id: acctB,
        miner_id: 'bitmain-antminer-l9-17gh',
        price: 999,
        currency: 'USD',
        offer_url: `https://evil.test/hack`,
      });
      expect(mutMerchantOfferErr).not.toBeNull();

      // 3. Merchant A cannot read Merchant B's inactive vendor_offers
      const { data: readInactiveB } = await clientA
        .from('vendor_offers')
        .select('*')
        .eq('vendor_id', vendorIdB)
        .eq('is_active', false);
      expect(readInactiveB).toEqual([]);

      // 4. Merchant A cannot update or insert Merchant B's vendor_offers
      await clientA
        .from('vendor_offers')
        .update({ price_amount: 1 })
        .eq('id', activeOfferBId);
      const { data: checkPriceB } = await admin
        .from('vendor_offers')
        .select('price_amount')
        .eq('id', activeOfferBId)
        .single();
      expect(Number(checkPriceB!.price_amount)).toBe(3500);

      const { error: insertForBErr } = await clientA.from('vendor_offers').insert({
        vendor_id: vendorIdB,
        miner_id: 'bitmain-antminer-l9-17gh',
        url: `https://evil-${ts}.test`,
        price_amount: 1000,
        currency: 'USD',
        scraped_at: new Date().toISOString(),
        source: 'manual',
      });
      expect(insertForBErr).not.toBeNull();

      // 5. Merchant A cannot read Merchant B's outbound_clicks or claims
      const { data: readClicksB } = await clientA
        .from('outbound_clicks')
        .select('*')
        .eq('offer_id', activeOfferBId);
      expect(readClicksB).toEqual([]);

      const { data: readClaimsB } = await clientA
        .from('merchant_claims')
        .select('*')
        .eq('merchant_id', acctB);
      expect(readClaimsB).toEqual([]);

      // 6. Merchant A cannot self-escalate verification_status via Postgres client
      const { error: escErr } = await clientA
        .from('merchant_accounts')
        .update({ verification_status: 'verified' })
        .eq('id', acctA);
      expect(escErr).not.toBeNull();
    } finally {
      await admin.from('vendors').delete().in('id', [vendorIdA, vendorIdB]);
      if (userIdA) await admin.auth.admin.deleteUser(userIdA);
      if (userIdB) await admin.auth.admin.deleteUser(userIdB);
    }
  });
});
