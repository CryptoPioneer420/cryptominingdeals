-- Supabase Migration: 00008_phase15_contracts.sql
-- Phase 1.5 Contracts: Vendor Badge Key Enum (§5 & §5a), Evidence & Snapshot Metadata,
-- Prefix Validation Constraint, and F04 Hydro Quarantine Log.

-- ============================================================================
-- 1. VENDOR BADGE KEY ENUM (§5 & §5a)
-- ============================================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'vendor_badge_key') THEN
    CREATE TYPE vendor_badge_key AS ENUM (
      'legit',
      'suspect:brand_auth_dispute',
      'suspect:unverified_official_claim',
      'suspect:unresolved_delivery_or_legal_claim',
      'scam:manufacturer_impersonation_warning'
    );
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'vendor_trust_status') THEN
    CREATE TYPE vendor_trust_status AS ENUM (
      'legit',
      'suspect',
      'scam'
    );
  END IF;
END $$;

-- ============================================================================
-- 2. MERCHANT ACCOUNTS / VENDOR EXTENSIONS
-- ============================================================================

ALTER TABLE merchant_accounts
  ADD COLUMN IF NOT EXISTS trust_status vendor_trust_status,
  ADD COLUMN IF NOT EXISTS badge_key vendor_badge_key,
  ADD COLUMN IF NOT EXISTS evidence_urls TEXT[] DEFAULT '{}'::text[],
  ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS snapshot_ref TEXT,
  ADD COLUMN IF NOT EXISTS snapshot_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS criteria_version TEXT DEFAULT 'R2-P1-VEND-03';

-- Prefix-Validation Rule Constraint on merchant_accounts:
-- If trust_status and badge_key are set, prefix of badge_key MUST match trust_status
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_vendor_badge_prefix_match'
  ) THEN
    ALTER TABLE merchant_accounts
      ADD CONSTRAINT chk_vendor_badge_prefix_match CHECK (
        badge_key IS NULL OR trust_status IS NULL OR (
          (trust_status = 'legit' AND badge_key = 'legit') OR
          (trust_status = 'suspect' AND badge_key IN (
            'suspect:brand_auth_dispute',
            'suspect:unverified_official_claim',
            'suspect:unresolved_delivery_or_legal_claim'
          )) OR
          (trust_status = 'scam' AND badge_key = 'scam:manufacturer_impersonation_warning')
        )
      );
  END IF;
END $$;

-- ============================================================================
-- 3. F04 HYDRO SPEC QUARANTINE LOG TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS hydro_spec_quarantine_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  miner_id TEXT,
  raw_payload JSONB NOT NULL,
  rejection_reasons TEXT[] NOT NULL,
  quarantined_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_hydro_quarantine_miner
  ON hydro_spec_quarantine_log (miner_id, quarantined_at DESC);
