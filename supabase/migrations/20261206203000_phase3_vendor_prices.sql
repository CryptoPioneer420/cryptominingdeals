-- Supabase Migration: 20261206203000_phase3_vendor_prices.sql
-- Phase 3: Compliant Vendor Pricing, Compliance Audit, Match Queue, Price History & Outbound Clicks

-- 1. Vendors Registry
CREATE TABLE IF NOT EXISTS public.vendors (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  domain TEXT UNIQUE,
  country TEXT,
  ships_to TEXT[] NOT NULL DEFAULT '{}',
  platform TEXT NOT NULL DEFAULT 'unknown',
  status TEXT NOT NULL DEFAULT 'listed' CHECK (status IN ('listed', 'verified', 'paused', 'blocked', 'manual_or_feed')),
  affiliate_program_id TEXT,
  scrape_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Vendor Compliance Audit (robots.txt + ToS clause tracking)
CREATE TABLE IF NOT EXISTS public.vendor_compliance (
  vendor_id TEXT PRIMARY KEY REFERENCES public.vendors(id) ON DELETE CASCADE,
  robots_txt_raw TEXT,
  robots_allows_paths BOOLEAN NOT NULL DEFAULT false,
  crawl_delay INTEGER CHECK (crawl_delay IS NULL OR crawl_delay >= 0),
  tos_url TEXT,
  tos_scraping_clause TEXT NOT NULL DEFAULT 'unclear' CHECK (tos_scraping_clause IN ('none', 'prohibits', 'unclear')),
  checked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  checked_by TEXT NOT NULL DEFAULT 'automated_audit',
  notes TEXT
);

-- 3. Live Vendor Offers
CREATE TABLE IF NOT EXISTS public.vendor_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id TEXT NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  miner_id TEXT NOT NULL REFERENCES public.miners(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  price_amount NUMERIC(14, 2) NOT NULL CHECK (price_amount > 0),
  currency TEXT NOT NULL,
  price_basis TEXT NOT NULL DEFAULT 'excl_tax' CHECK (price_basis IN ('excl_tax', 'incl_tax')),
  condition TEXT NOT NULL DEFAULT 'new' CHECK (condition IN ('new', 'used', 'refurb')),
  stock TEXT NOT NULL DEFAULT 'unknown' CHECK (stock IN ('in_stock', 'preorder', 'out_of_stock', 'unknown')),
  incoterm TEXT NOT NULL DEFAULT 'unknown',
  ships_from_country TEXT NOT NULL DEFAULT 'unknown',
  batch_date DATE,
  scraped_at TIMESTAMPTZ NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('scrape', 'feed', 'manual', 'api')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (vendor_id, url)
);

CREATE INDEX IF NOT EXISTS idx_vendor_offers_active_miner
  ON public.vendor_offers (miner_id, price_amount)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_vendor_offers_vendor_id
  ON public.vendor_offers (vendor_id);

CREATE INDEX IF NOT EXISTS idx_vendor_offers_scraped_at
  ON public.vendor_offers (scraped_at)
  WHERE is_active = true;

-- 4. Historical Vendor Offer Price Snapshots
CREATE TABLE IF NOT EXISTS public.vendor_offer_history (
  id BIGSERIAL PRIMARY KEY,
  offer_id UUID NOT NULL REFERENCES public.vendor_offers(id) ON DELETE CASCADE,
  price_amount NUMERIC(14, 2) NOT NULL CHECK (price_amount > 0),
  currency TEXT NOT NULL,
  observed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_vendor_offer_history_offer_observed
  ON public.vendor_offer_history (offer_id, observed_at DESC);

-- 5. Scrape Runs Monitoring Log
CREATE TABLE IF NOT EXISTS public.scrape_runs (
  id BIGSERIAL PRIMARY KEY,
  vendor_id TEXT NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at TIMESTAMPTZ,
  http_status INTEGER,
  items_found INTEGER NOT NULL DEFAULT 0,
  items_matched INTEGER NOT NULL DEFAULT 0,
  error TEXT
);

CREATE INDEX IF NOT EXISTS idx_scrape_runs_vendor_started
  ON public.scrape_runs (vendor_id, started_at DESC);

-- 6. Uncertain Match / Outlier Plausibility Queue (requires Admin approval before going live)
CREATE TABLE IF NOT EXISTS public.offer_match_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vendor_id TEXT NOT NULL REFERENCES public.vendors(id) ON DELETE CASCADE,
  raw_title TEXT NOT NULL,
  url TEXT NOT NULL,
  price_amount NUMERIC(14, 2) NOT NULL CHECK (price_amount > 0),
  currency TEXT NOT NULL,
  price_basis TEXT NOT NULL DEFAULT 'excl_tax' CHECK (price_basis IN ('excl_tax', 'incl_tax')),
  condition TEXT NOT NULL DEFAULT 'new' CHECK (condition IN ('new', 'used', 'refurb')),
  stock TEXT NOT NULL DEFAULT 'unknown' CHECK (stock IN ('in_stock', 'preorder', 'out_of_stock', 'unknown')),
  incoterm TEXT NOT NULL DEFAULT 'unknown',
  ships_from_country TEXT NOT NULL DEFAULT 'unknown',
  suggested_miner_id TEXT REFERENCES public.miners(id) ON DELETE SET NULL,
  confidence NUMERIC(4, 3),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  scraped_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE (vendor_id, url)
);

CREATE INDEX IF NOT EXISTS idx_offer_match_queue_status
  ON public.offer_match_queue (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_offer_match_queue_suggested_miner
  ON public.offer_match_queue (suggested_miner_id);

-- 7. Outbound Click Log (/go/<offer_id> — strictly NO IP address stored)
CREATE TABLE IF NOT EXISTS public.outbound_clicks (
  id BIGSERIAL PRIMARY KEY,
  offer_id UUID NOT NULL REFERENCES public.vendor_offers(id) ON DELETE CASCADE,
  ts TIMESTAMPTZ NOT NULL DEFAULT now(),
  country TEXT,
  referrer_path TEXT
);

CREATE INDEX IF NOT EXISTS idx_outbound_clicks_offer_ts
  ON public.outbound_clicks (offer_id, ts DESC);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.vendors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_compliance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_offer_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scrape_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offer_match_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.outbound_clicks ENABLE ROW LEVEL SECURITY;

-- Public read policies (approved/active offers & listed/verified vendors only)
CREATE POLICY "Public can read active listed or verified vendors"
  ON public.vendors
  FOR SELECT
  TO anon, authenticated
  USING (status IN ('listed', 'verified'));

CREATE POLICY "Admin can manage vendors"
  ON public.vendors
  FOR ALL
  TO authenticated
  USING ((SELECT is_admin()))
  WITH CHECK ((SELECT is_admin()));

CREATE POLICY "Admin can manage vendor_compliance"
  ON public.vendor_compliance
  FOR ALL
  TO authenticated
  USING ((SELECT is_admin()))
  WITH CHECK ((SELECT is_admin()));

CREATE POLICY "Public can read active vendor_offers"
  ON public.vendor_offers
  FOR SELECT
  TO anon, authenticated
  USING (
    is_active = true
    AND EXISTS (
      SELECT 1 FROM public.vendors v
      WHERE v.id = vendor_id
        AND v.status IN ('listed', 'verified')
    )
  );

CREATE POLICY "Admin can manage vendor_offers"
  ON public.vendor_offers
  FOR ALL
  TO authenticated
  USING ((SELECT is_admin()))
  WITH CHECK ((SELECT is_admin()));

CREATE POLICY "Public can read offer history for active offers"
  ON public.vendor_offer_history
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.vendor_offers vo
      WHERE vo.id = offer_id AND vo.is_active = true
    )
  );

CREATE POLICY "Admin can manage vendor_offer_history"
  ON public.vendor_offer_history
  FOR ALL
  TO authenticated
  USING ((SELECT is_admin()))
  WITH CHECK ((SELECT is_admin()));

CREATE POLICY "Admin can manage scrape_runs"
  ON public.scrape_runs
  FOR ALL
  TO authenticated
  USING ((SELECT is_admin()))
  WITH CHECK ((SELECT is_admin()));

CREATE POLICY "Admin can manage offer_match_queue"
  ON public.offer_match_queue
  FOR ALL
  TO authenticated
  USING ((SELECT is_admin()))
  WITH CHECK ((SELECT is_admin()));

CREATE POLICY "Admin can manage outbound_clicks"
  ON public.outbound_clicks
  FOR ALL
  TO authenticated
  USING ((SELECT is_admin()))
  WITH CHECK ((SELECT is_admin()));
