-- Supabase Migration: 20261206224000_phase7_merchant_dashboard.sql
-- Phase 7: Merchant Dashboard, Vendor Claims, Verification Workflow, Self-Service Feed/Offers & Strict RLS

-- 1. Link merchant_accounts to vendors + add verification/feed metadata + fix UNIQUE(company_name)
ALTER TABLE public.merchant_accounts
  ADD COLUMN IF NOT EXISTS vendor_id TEXT UNIQUE REFERENCES public.vendors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS legal_representative TEXT,
  ADD COLUMN IF NOT EXISTS registration_number TEXT,
  ADD COLUMN IF NOT EXISTS registration_doc_path TEXT,
  ADD COLUMN IF NOT EXISTS feed_url TEXT,
  ADD COLUMN IF NOT EXISTS feed_format TEXT CHECK (feed_format IS NULL OR feed_format IN ('csv', 'json')),
  ADD COLUMN IF NOT EXISTS feed_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scraping_disabled BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_merchant_accounts_vendor_id
  ON public.merchant_accounts (vendor_id);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'uq_merchant_accounts_company_name'
  ) THEN
    ALTER TABLE public.merchant_accounts
      ADD CONSTRAINT uq_merchant_accounts_company_name UNIQUE (company_name);
  END IF;
END $$;

-- 2. Add verified_at to public.vendors for public badge display ("Von uns verifiziert am <Datum>")
ALTER TABLE public.vendors
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ;

-- 3. Expand merchant_team_members roles to include Phase 7 roles: merchant_owner, merchant_staff, admin
ALTER TABLE public.merchant_team_members
  DROP CONSTRAINT IF EXISTS merchant_team_members_role_check;

ALTER TABLE public.merchant_team_members
  ADD CONSTRAINT merchant_team_members_role_check
    CHECK (role IN ('merchant_owner', 'merchant_staff', 'admin', 'marketing', 'finance', 'viewer'));

ALTER TABLE public.merchant_team_members
  ALTER COLUMN role SET DEFAULT 'merchant_staff';

CREATE INDEX IF NOT EXISTS idx_merchant_team_members_merchant_user
  ON public.merchant_team_members (merchant_id, user_id);

-- 4. Vendor Domain Claims Table
CREATE TABLE IF NOT EXISTS public.merchant_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES public.merchant_accounts(id) ON DELETE CASCADE,
  vendor_id TEXT NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  domain TEXT NOT NULL,
  method TEXT NOT NULL CHECK (method IN ('dns_txt', 'well_known', 'domain_email')),
  token TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'approved', 'rejected')),
  proof_notes TEXT,
  verified_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_merchant_claims_merchant_id ON public.merchant_claims (merchant_id);
CREATE INDEX IF NOT EXISTS idx_merchant_claims_vendor_id ON public.merchant_claims (vendor_id);
CREATE INDEX IF NOT EXISTS idx_merchant_claims_status ON public.merchant_claims (status, created_at DESC);

-- 5. Merchant Verification Submissions Table
CREATE TABLE IF NOT EXISTS public.merchant_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  merchant_id UUID NOT NULL REFERENCES public.merchant_accounts(id) ON DELETE CASCADE,
  vendor_id TEXT REFERENCES public.vendors(id) ON DELETE SET NULL,
  legal_entity_name TEXT NOT NULL,
  country TEXT NOT NULL,
  legal_representative TEXT NOT NULL,
  registration_number TEXT NOT NULL,
  registration_doc_name TEXT NOT NULL,
  registration_doc_mime TEXT,
  registration_doc_size INTEGER CHECK (registration_doc_size IS NULL OR registration_doc_size >= 0),
  registration_doc_sha256 TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes TEXT,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_merchant_verifications_merchant ON public.merchant_verifications (merchant_id);
CREATE INDEX IF NOT EXISTS idx_merchant_verifications_vendor ON public.merchant_verifications (vendor_id);
CREATE INDEX IF NOT EXISTS idx_merchant_verifications_status ON public.merchant_verifications (status, submitted_at DESC);

-- 6. Helper Functions & Self-Escalation Guard Trigger
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  RETURN COALESCE(
    (auth.jwt() ->> 'role' = 'admin')
    OR (auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'),
    false
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.user_owns_merchant(target_merchant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.merchant_accounts ma
    WHERE ma.id = target_merchant_id
      AND (
        ma.user_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.merchant_team_members mtm
          WHERE mtm.merchant_id = ma.id
            AND mtm.user_id = auth.uid()
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.user_owns_vendor(target_vendor_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT target_vendor_id IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.merchant_accounts ma
      WHERE ma.vendor_id = target_vendor_id
        AND (
          ma.user_id = auth.uid()
          OR EXISTS (
            SELECT 1
            FROM public.merchant_team_members mtm
            WHERE mtm.merchant_id = ma.id
              AND mtm.user_id = auth.uid()
          )
        )
    );
$$;

CREATE OR REPLACE FUNCTION public.prevent_merchant_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  -- Block authenticated non-admin users from altering admin/verified/claim-locked fields
  IF auth.uid() IS NOT NULL AND NOT COALESCE(public.is_admin(), false) THEN
    IF NEW.verification_status IS DISTINCT FROM OLD.verification_status
       OR NEW.verified_at IS DISTINCT FROM OLD.verified_at
       OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
       OR NEW.vendor_id IS DISTINCT FROM OLD.vendor_id
       OR NEW.plan_tier IS DISTINCT FROM OLD.plan_tier
       OR NEW.trust_status IS DISTINCT FROM OLD.trust_status
       OR NEW.badge_key IS DISTINCT FROM OLD.badge_key THEN
      RAISE EXCEPTION 'Forbidden: cannot modify privileged merchant verification or vendor binding fields';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_merchant_self_escalation ON public.merchant_accounts;
CREATE TRIGGER trg_prevent_merchant_self_escalation
  BEFORE UPDATE ON public.merchant_accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_merchant_self_escalation();

-- 7. Harden RLS Policies across merchant & vendor tables
ALTER TABLE public.merchant_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.merchant_verifications ENABLE ROW LEVEL SECURITY;

-- Prevent merchants from reading or modifying other merchants' merchant_offers
DROP POLICY IF EXISTS "Public read active offers" ON public.merchant_offers;
DROP POLICY IF EXISTS "Merchant manage own offers" ON public.merchant_offers;

CREATE POLICY "Merchants manage own merchant_offers only"
  ON public.merchant_offers
  FOR ALL
  TO authenticated
  USING (public.user_owns_merchant(merchant_id) OR public.is_admin())
  WITH CHECK (public.user_owns_merchant(merchant_id) OR public.is_admin());

-- Allow merchants (owner + staff) to read own merchant_accounts
DROP POLICY IF EXISTS "Users read own merchant" ON public.merchant_accounts;
CREATE POLICY "Users read own merchant"
  ON public.merchant_accounts
  FOR SELECT
  TO authenticated
  USING (public.user_owns_merchant(id) OR public.is_admin());

-- Claim RLS: merchants only see/create their own pending claims
CREATE POLICY "Merchants manage own claims"
  ON public.merchant_claims
  FOR ALL
  TO authenticated
  USING (public.user_owns_merchant(merchant_id) OR public.is_admin())
  WITH CHECK (public.user_owns_merchant(merchant_id) OR public.is_admin());

-- Verification RLS: merchants only see/create their own verification submissions
CREATE POLICY "Merchants manage own verifications"
  ON public.merchant_verifications
  FOR ALL
  TO authenticated
  USING (public.user_owns_merchant(merchant_id) OR public.is_admin())
  WITH CHECK (public.user_owns_merchant(merchant_id) OR public.is_admin());

-- Vendor Offers RLS: merchants can read/insert/update/delete ONLY their claimed vendor_id (manual/feed)
CREATE POLICY "Merchants manage own vendor_offers"
  ON public.vendor_offers
  FOR ALL
  TO authenticated
  USING (public.user_owns_vendor(vendor_id) OR public.is_admin())
  WITH CHECK (
    (public.user_owns_vendor(vendor_id) AND source IN ('manual', 'feed'))
    OR public.is_admin()
  );

-- Outbound Clicks RLS: merchants read ONLY clicks belonging to their claimed vendor's offers
CREATE POLICY "Merchants read own outbound clicks"
  ON public.outbound_clicks
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.vendor_offers vo
      WHERE vo.id = offer_id
        AND public.user_owns_vendor(vo.vendor_id)
    )
    OR public.is_admin()
  );
