-- Supabase Migration: 20261206190100_phase1_catalog_and_oracle.sql
-- Phase 1 Data Core:
-- 1. Add miner_algorithms registry table
-- 2. Add hashrate_value + generated hashrate_base (H/s or Sol/s) and unique (brand_slug, model_slug) on miners
-- 3. Add miner_slug_redirects for 301 redirects of changed slugs/IDs
-- 4. Recreate oracle_snapshots matching live Cloudflare cron fetcher schema

-- ============================================================================
-- 1. MINER_ALGORITHMS REGISTRY TABLE
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.miner_algorithms (
  name TEXT PRIMARY KEY,
  unit_family TEXT NOT NULL CHECK (unit_family IN ('hash', 'sol')),
  supported_in_calculator BOOLEAN NOT NULL DEFAULT FALSE,
  primary_coins TEXT[] NOT NULL DEFAULT '{}'::text[],
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.miner_algorithms ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'miner_algorithms'
      AND policyname = 'Public can read miner_algorithms'
  ) THEN
    CREATE POLICY "Public can read miner_algorithms"
      ON public.miner_algorithms
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'miner_algorithms'
      AND policyname = 'Admin can manage miner_algorithms'
  ) THEN
    CREATE POLICY "Admin can manage miner_algorithms"
      ON public.miner_algorithms
      FOR ALL
      TO authenticated
      USING (is_admin())
      WITH CHECK (is_admin());
  END IF;
END $$;

-- ============================================================================
-- 2. MINERS TABLE EXTENSIONS (hashrate_value, hashrate_base, unique slug)
-- ============================================================================
ALTER TABLE public.miners
  ADD COLUMN IF NOT EXISTS hashrate_value NUMERIC;

UPDATE public.miners
SET hashrate_value = hashrate
WHERE hashrate_value IS NULL;

ALTER TABLE public.miners
  ADD COLUMN IF NOT EXISTS hashrate_base NUMERIC GENERATED ALWAYS AS (
    CASE hashrate_unit
      WHEN 'H/s' THEN hashrate
      WHEN 'Sol/s' THEN hashrate
      WHEN 'kH/s' THEN hashrate * 1000
      WHEN 'kSol/s' THEN hashrate * 1000
      WHEN 'MH/s' THEN hashrate * 1000000
      WHEN 'MSol/s' THEN hashrate * 1000000
      WHEN 'GH/s' THEN hashrate * 1000000000
      WHEN 'TH/s' THEN hashrate * 1000000000000
      WHEN 'PH/s' THEN hashrate * 1000000000000000
      WHEN 'EH/s' THEN hashrate * 1000000000000000000
      ELSE NULL
    END
  ) STORED;

CREATE UNIQUE INDEX IF NOT EXISTS idx_miners_unique_brand_model
  ON public.miners (LOWER(brand_slug), LOWER(model_slug))
  WHERE brand_slug IS NOT NULL AND model_slug IS NOT NULL;

-- ============================================================================
-- 3. MINER_SLUG_REDIRECTS TABLE (301 Redirects for renamed IDs/Slugs)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.miner_slug_redirects (
  old_brand_slug TEXT NOT NULL,
  old_slug TEXT NOT NULL,
  new_brand_slug TEXT NOT NULL,
  new_slug TEXT NOT NULL,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (old_brand_slug, old_slug)
);

ALTER TABLE public.miner_slug_redirects ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'miner_slug_redirects'
      AND policyname = 'Public can read miner_slug_redirects'
  ) THEN
    CREATE POLICY "Public can read miner_slug_redirects"
      ON public.miner_slug_redirects
      FOR SELECT
      TO anon, authenticated
      USING (true);
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'miner_slug_redirects'
      AND policyname = 'Admin can manage miner_slug_redirects'
  ) THEN
    CREATE POLICY "Admin can manage miner_slug_redirects"
      ON public.miner_slug_redirects
      FOR ALL
      TO authenticated
      USING (is_admin())
      WITH CHECK (is_admin());
  END IF;
END $$;

-- ============================================================================
-- 4. RECREATE ORACLE_SNAPSHOTS MATCHING LIVE CRON FETCHER SCHEMA
-- ============================================================================
DROP TABLE IF EXISTS public.oracle_snapshots;

CREATE TABLE public.oracle_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  snapshot_id TEXT UNIQUE NOT NULL,
  mode TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source_updated_at TIMESTAMPTZ,
  freshness_status TEXT NOT NULL CHECK (
    freshness_status IN ('fresh', 'stale', 'network_quiet', 'unconfirmed', 'failed')
  ),
  btc_price_usd NUMERIC,
  btc_difficulty NUMERIC,
  btc_block_reward NUMERIC,
  btc_block_height BIGINT,
  btc_block_hash TEXT,
  ltc_price_usd NUMERIC,
  ltc_difficulty NUMERIC,
  ltc_block_reward NUMERIC,
  ltc_block_height BIGINT,
  doge_price_usd NUMERIC,
  doge_difficulty NUMERIC,
  doge_block_reward NUMERIC,
  doge_block_height BIGINT,
  doge_block_hash TEXT,
  fx_rates JSONB NOT NULL DEFAULT '{}'::jsonb,
  fx_source TEXT,
  fx_updated_at TIMESTAMPTZ,
  sources JSONB NOT NULL DEFAULT '{}'::jsonb,
  payload JSONB NOT NULL,
  response_sha256 TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_oracle_snapshots_fetched_desc
  ON public.oracle_snapshots (fetched_at DESC);

CREATE INDEX idx_oracle_snapshots_freshness
  ON public.oracle_snapshots (freshness_status, fetched_at DESC);

ALTER TABLE public.oracle_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public can read oracle_snapshots"
  ON public.oracle_snapshots
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY "Admin can manage oracle_snapshots"
  ON public.oracle_snapshots
  FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());
