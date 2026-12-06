-- Supabase Migration: 00007_v2_audit_extensions.sql
-- V2 Audit Extensions: Brand/Model Slugs, Cooling Infra Specs, Solo Lottery Metrics,
-- Vendor Trust Meta, Landed Cost Profiles, Condition/Warranty Specs, and Oracle Snapshots.
-- Fully idempotent using IF NOT EXISTS.

-- ============================================================================
-- 1. MINERS TABLE EXTENSIONS
-- ============================================================================

ALTER TABLE miners
  ADD COLUMN IF NOT EXISTS brand_slug TEXT,
  ADD COLUMN IF NOT EXISTS model_slug TEXT,
  ADD COLUMN IF NOT EXISTS cooling_infra_spec JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS solo_lottery_metrics JSONB DEFAULT null;

CREATE INDEX IF NOT EXISTS idx_miners_brand_slug ON miners(brand_slug);
CREATE INDEX IF NOT EXISTS idx_miners_brand_model_slug ON miners(brand_slug, model_slug);
CREATE INDEX IF NOT EXISTS idx_miners_cooling_infra_spec ON miners USING GIN (cooling_infra_spec);
CREATE INDEX IF NOT EXISTS idx_miners_solo_lottery_metrics ON miners USING GIN (solo_lottery_metrics);

COMMENT ON COLUMN miners.brand_slug IS 'Normalized manufacturer slug (e.g., bitmain, canaan, bitaxe) for /miners/[brand]/[slug] routing';
COMMENT ON COLUMN miners.model_slug IS 'Normalized model slug within brand namespace for /miners/[brand]/[slug] routing';
COMMENT ON COLUMN miners.cooling_infra_spec IS 'JSONB: { cooling_type, pue_overhead_factor, dry_cooler_or_cdu_required, periphery_capex_usd, voltage, phase, flow_rate_l_min, inlet_temp_range_c, pipe_connector_spec, heat_reuse_potential_kw }';
COMMENT ON COLUMN miners.solo_lottery_metrics IS 'JSONB: { is_solo_capable, daily_block_odds_pct, yearly_block_odds_pct, expected_years_to_block }';

-- ============================================================================
-- 2. MERCHANT ACCOUNTS (VENDOR) EXTENSIONS
-- ============================================================================

ALTER TABLE merchant_accounts
  ADD COLUMN IF NOT EXISTS vendor_trust_meta JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_merchant_accounts_trust_meta ON merchant_accounts USING GIN (vendor_trust_meta);

COMMENT ON COLUMN merchant_accounts.vendor_trust_meta IS 'JSONB: { status: legit|suspect|scam, sub_category, evidence_urls, verified_at, snapshot_sha256, buyer_protection_payments }';

-- ============================================================================
-- 3. MERCHANT OFFERS & MINER VENDOR LINKS EXTENSIONS
-- ============================================================================

ALTER TABLE merchant_offers
  ADD COLUMN IF NOT EXISTS landed_cost_profile JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS condition_warranty_spec JSONB DEFAULT '{}'::jsonb;

ALTER TABLE miner_vendor_links
  ADD COLUMN IF NOT EXISTS landed_cost_profile JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS condition_warranty_spec JSONB DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_merchant_offers_landed_cost ON merchant_offers USING GIN (landed_cost_profile);
CREATE INDEX IF NOT EXISTS idx_merchant_offers_warranty_spec ON merchant_offers USING GIN (condition_warranty_spec);
CREATE INDEX IF NOT EXISTS idx_miner_vendor_links_landed_cost ON miner_vendor_links USING GIN (landed_cost_profile);
CREATE INDEX IF NOT EXISTS idx_miner_vendor_links_warranty_spec ON miner_vendor_links USING GIN (condition_warranty_spec);

COMMENT ON COLUMN merchant_offers.landed_cost_profile IS 'JSONB: { shipping_from_country, incoterm: DDP|DAP|EXW|unknown, vat_included, us_tariff_rate_pct, eu_duty_rate_pct, estimated_shipping_usd, delivery_days }';
COMMENT ON COLUMN merchant_offers.condition_warranty_spec IS 'JSONB: { condition: new|used|refurbished, warranty_provider: manufacturer|vendor|none, warranty_days, rma_repair_region, assumed_downtime_pct }';
COMMENT ON COLUMN miner_vendor_links.landed_cost_profile IS 'JSONB: { shipping_from_country, incoterm: DDP|DAP|EXW|unknown, vat_included, us_tariff_rate_pct, eu_duty_rate_pct, estimated_shipping_usd, delivery_days }';
COMMENT ON COLUMN miner_vendor_links.condition_warranty_spec IS 'JSONB: { condition: new|used|refurbished, warranty_provider: manufacturer|vendor|none, warranty_days, rma_repair_region, assumed_downtime_pct }';

-- ============================================================================
-- 4. ORACLE SNAPSHOTS TABLE (Cloudflare Cron Fetcher Target)
-- ============================================================================

CREATE TABLE IF NOT EXISTS oracle_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  coin_ticker TEXT NOT NULL,
  algorithm TEXT NOT NULL,
  source TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_updated_at TIMESTAMPTZ,
  block_height BIGINT,
  block_hash TEXT,
  difficulty NUMERIC NOT NULL,
  block_reward NUMERIC NOT NULL,
  nethash NUMERIC,
  price_usd NUMERIC NOT NULL,
  freshness_status TEXT CHECK (
    freshness_status IN ('fresh', 'stale', 'network_quiet', 'unconfirmed', 'failed')
  ),
  response_sha256 TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_oracle_snapshots_ticker_fetched
  ON oracle_snapshots (coin_ticker, fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_oracle_snapshots_algorithm
  ON oracle_snapshots (algorithm, fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_oracle_snapshots_freshness
  ON oracle_snapshots (freshness_status);

ALTER TABLE oracle_snapshots ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'oracle_snapshots'
      AND policyname = 'Public read access for oracle_snapshots'
  ) THEN
    CREATE POLICY "Public read access for oracle_snapshots"
      ON oracle_snapshots FOR SELECT
      USING (true);
  END IF;
END $$;
