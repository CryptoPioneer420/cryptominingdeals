-- ============================================================================
-- COMBINED MIGRATION: 00003 through 00006
-- Generated: 2026-02-22
--
-- This file combines the following individual migrations into a single
-- idempotent, transactional script:
--
--   00003_cashback_tables.sql    - Cashback leads, outbound events, claims
--   00004_merchant_system.sql    - Merchant accounts, offers, leads, watchlists
--   00005_merchant_rls.sql       - RLS policies for merchant tables
--   00006_lead_request_hashes.sql - Hash columns on lead_requests
--
-- Prerequisites:
--   - update_updated_at_column() function must exist (from earlier migration)
--   - is_admin() function must exist (from earlier migration)
--   - miners table must exist (from earlier migration)
--   - auth.users table must exist (Supabase built-in)
--
-- Error handling notes:
--   - Wrapped in a transaction: any failure rolls back ALL changes
--   - All CREATE TABLE use IF NOT EXISTS for idempotency
--   - All CREATE INDEX use IF NOT EXISTS for idempotency
--   - ALTER TABLE ADD COLUMN uses IF NOT EXISTS for idempotency
--   - CREATE POLICY does NOT support IF NOT EXISTS in PostgreSQL;
--     duplicate policy errors will cause a rollback
--   - CREATE OR REPLACE FUNCTION is used where supported
--   - If re-running after partial success, drop conflicting policies first
-- ============================================================================

BEGIN;

-- ############################################################################
-- SECTION 1: CASHBACK TABLES (from 00003_cashback_tables.sql)
-- Creates: cashback_leads, outbound_events, cashback_claims
-- Plus indexes, triggers, and RLS policies
-- ############################################################################

-- --------------------------------------------------------------------------
-- 1.1 CASHBACK LEADS TABLE
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS cashback_leads (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  reference_id TEXT UNIQUE NOT NULL,           -- "CB-A7X92K"
  email_hash TEXT NOT NULL,                     -- SHA-256 hash (never store raw email)
  verification_token TEXT NOT NULL,             -- For claim submission link
  session_id TEXT,                              -- Browser session UUID
  merchant_id TEXT,                             -- Slug of merchant
  merchant_name TEXT,
  offer_id TEXT,                                -- Miner slug if applicable
  ip_hash TEXT,                                 -- Hashed IP for rate limiting
  status TEXT NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'emailed', 'clicked_submit', 'submitted', 'expired')),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes (IF NOT EXISTS for idempotency)
CREATE INDEX IF NOT EXISTS idx_leads_reference ON cashback_leads(reference_id);
CREATE INDEX IF NOT EXISTS idx_leads_email_hash ON cashback_leads(email_hash);
CREATE INDEX IF NOT EXISTS idx_leads_session ON cashback_leads(session_id);
CREATE INDEX IF NOT EXISTS idx_leads_status ON cashback_leads(status);
CREATE INDEX IF NOT EXISTS idx_leads_ip_hash ON cashback_leads(ip_hash, created_at DESC);

-- Trigger: auto-update updated_at
-- Note: DROP IF EXISTS to make re-runs safe
DROP TRIGGER IF EXISTS cashback_leads_updated_at ON cashback_leads;
CREATE TRIGGER cashback_leads_updated_at
  BEFORE UPDATE ON cashback_leads
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- --------------------------------------------------------------------------
-- 1.2 OUTBOUND EVENTS TABLE
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS outbound_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  session_id TEXT NOT NULL,
  lead_id UUID REFERENCES cashback_leads(id) ON DELETE SET NULL,
  merchant_id TEXT NOT NULL,
  merchant_name TEXT,
  target_url TEXT NOT NULL,
  offer_id TEXT,                                -- Miner slug
  ip_hash TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_outbound_session ON outbound_events(session_id);
CREATE INDEX IF NOT EXISTS idx_outbound_lead ON outbound_events(lead_id);
CREATE INDEX IF NOT EXISTS idx_outbound_merchant ON outbound_events(merchant_id);
CREATE INDEX IF NOT EXISTS idx_outbound_created ON outbound_events(created_at DESC);

-- --------------------------------------------------------------------------
-- 1.3 CASHBACK CLAIMS TABLE
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS cashback_claims (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id UUID NOT NULL REFERENCES cashback_leads(id) ON DELETE CASCADE,
  reference_id TEXT NOT NULL,                   -- Same as lead reference_id
  email_hash TEXT NOT NULL,
  merchant TEXT NOT NULL,
  order_date DATE NOT NULL,
  order_amount NUMERIC(12, 2) NOT NULL,
  order_currency TEXT NOT NULL DEFAULT 'USD'
    CHECK (order_currency IN ('USD', 'EUR', 'GBP', 'CNY')),
  order_number TEXT,
  invoice_path TEXT,                            -- Supabase Storage path
  status TEXT NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'under_review', 'needs_info', 'approved', 'rejected', 'paid')),
  fraud_flags TEXT[] DEFAULT '{}',              -- Array of flags
  admin_notes TEXT,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_claims_lead ON cashback_claims(lead_id);
CREATE INDEX IF NOT EXISTS idx_claims_reference ON cashback_claims(reference_id);
CREATE INDEX IF NOT EXISTS idx_claims_status ON cashback_claims(status);
CREATE INDEX IF NOT EXISTS idx_claims_created ON cashback_claims(created_at DESC);

-- Trigger: auto-update updated_at
DROP TRIGGER IF EXISTS cashback_claims_updated_at ON cashback_claims;
CREATE TRIGGER cashback_claims_updated_at
  BEFORE UPDATE ON cashback_claims
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- --------------------------------------------------------------------------
-- 1.4 RLS POLICIES FOR CASHBACK TABLES
-- --------------------------------------------------------------------------

ALTER TABLE cashback_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbound_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cashback_claims ENABLE ROW LEVEL SECURITY;

-- Note: CREATE POLICY does not support IF NOT EXISTS.
-- If these policies already exist, this transaction will fail.
-- To re-run safely, DROP the policies first.

-- Service role bypasses RLS (used by API routes)
-- Admin can read all
CREATE POLICY "Admin can manage leads"
  ON cashback_leads FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "Admin can manage outbound events"
  ON outbound_events FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

CREATE POLICY "Admin can manage claims"
  ON cashback_claims FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());


-- ############################################################################
-- SECTION 2: MERCHANT SYSTEM (from 00004_merchant_system.sql)
-- Creates: merchant_accounts, merchant_team_members, merchant_offers,
--          price_history, lead_requests, lead_responses, user_watchlists,
--          merchant_trust_scores
-- Plus indexes, triggers, functions
-- ############################################################################

-- --------------------------------------------------------------------------
-- 2.1 MERCHANT ACCOUNTS
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS merchant_accounts (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  company_name TEXT NOT NULL,
  company_website TEXT,
  country TEXT,
  description TEXT,
  logo_url TEXT,
  affiliate_network TEXT,  -- "direct", "shareasale", "impact", etc.
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected', 'suspended')),
  verified_at TIMESTAMPTZ,
  verified_by UUID,
  api_key_hash TEXT UNIQUE,
  api_key_prefix TEXT,       -- First 8 chars for display: "cmd_live_abc12..."
  plan_tier TEXT NOT NULL DEFAULT 'free'
    CHECK (plan_tier IN ('free', 'basic', 'premium', 'enterprise')),
  contact_email TEXT,
  contact_phone TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Note: CREATE UNIQUE INDEX IF NOT EXISTS for idempotency
CREATE UNIQUE INDEX IF NOT EXISTS idx_merchant_user ON merchant_accounts(user_id);

DROP TRIGGER IF EXISTS merchant_accounts_updated_at ON merchant_accounts;
CREATE TRIGGER merchant_accounts_updated_at
  BEFORE UPDATE ON merchant_accounts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- --------------------------------------------------------------------------
-- 2.2 MERCHANT TEAM MEMBERS
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS merchant_team_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  merchant_id UUID REFERENCES merchant_accounts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer'
    CHECK (role IN ('admin', 'marketing', 'finance', 'viewer')),
  invited_by UUID,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(merchant_id, user_id)
);

-- --------------------------------------------------------------------------
-- 2.3 MERCHANT OFFERS
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS merchant_offers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  merchant_id UUID NOT NULL REFERENCES merchant_accounts(id) ON DELETE CASCADE,
  miner_id TEXT NOT NULL REFERENCES miners(id) ON DELETE CASCADE,
  price NUMERIC(12, 2) NOT NULL CHECK (price > 0),
  currency TEXT NOT NULL DEFAULT 'USD'
    CHECK (currency IN ('USD', 'EUR', 'GBP', 'CNY')),
  in_stock BOOLEAN DEFAULT true,
  stock_quantity INTEGER,
  delivery_days INTEGER,
  warranty_months INTEGER,
  offer_url TEXT NOT NULL,
  condition TEXT DEFAULT 'new'
    CHECK (condition IN ('new', 'refurbished', 'used')),
  is_featured BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(merchant_id, miner_id, condition)
);

CREATE INDEX IF NOT EXISTS idx_offers_miner ON merchant_offers(miner_id);
CREATE INDEX IF NOT EXISTS idx_offers_merchant ON merchant_offers(merchant_id);
CREATE INDEX IF NOT EXISTS idx_offers_price ON merchant_offers(price);
CREATE INDEX IF NOT EXISTS idx_offers_active ON merchant_offers(is_active) WHERE is_active = true;

DROP TRIGGER IF EXISTS merchant_offers_updated_at ON merchant_offers;
CREATE TRIGGER merchant_offers_updated_at
  BEFORE UPDATE ON merchant_offers
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- --------------------------------------------------------------------------
-- 2.4 PRICE HISTORY
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS price_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  offer_id UUID NOT NULL REFERENCES merchant_offers(id) ON DELETE CASCADE,
  merchant_id UUID NOT NULL,
  miner_id TEXT NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  currency TEXT NOT NULL,
  recorded_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_price_history_offer ON price_history(offer_id);
CREATE INDEX IF NOT EXISTS idx_price_history_miner ON price_history(miner_id, recorded_at DESC);

-- Function: Log price changes to history
CREATE OR REPLACE FUNCTION log_price_change()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.price IS DISTINCT FROM NEW.price THEN
    INSERT INTO price_history (offer_id, merchant_id, miner_id, price, currency)
    VALUES (NEW.id, NEW.merchant_id, NEW.miner_id, NEW.price, NEW.currency);
  END IF;
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS offer_price_change ON merchant_offers;
CREATE TRIGGER offer_price_change
  BEFORE UPDATE ON merchant_offers
  FOR EACH ROW EXECUTE FUNCTION log_price_change();

-- --------------------------------------------------------------------------
-- 2.5 LEAD REQUESTS
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS lead_requests (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_email TEXT NOT NULL,
  user_name TEXT,
  miner_id TEXT NOT NULL REFERENCES miners(id),
  country TEXT,
  budget_min NUMERIC(12, 2),
  budget_max NUMERIC(12, 2),
  quantity INTEGER DEFAULT 1,
  delivery_preference TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'responded', 'closed', 'expired')),
  created_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT (now() + INTERVAL '14 days')
);

CREATE INDEX IF NOT EXISTS idx_lead_requests_miner ON lead_requests(miner_id);
CREATE INDEX IF NOT EXISTS idx_lead_requests_status ON lead_requests(status);

-- --------------------------------------------------------------------------
-- 2.6 LEAD RESPONSES
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS lead_responses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id UUID NOT NULL REFERENCES lead_requests(id) ON DELETE CASCADE,
  merchant_id UUID NOT NULL REFERENCES merchant_accounts(id) ON DELETE CASCADE,
  offered_price NUMERIC(12, 2),
  offered_currency TEXT DEFAULT 'USD',
  delivery_days INTEGER,
  warranty_months INTEGER,
  message TEXT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(lead_id, merchant_id)
);

-- --------------------------------------------------------------------------
-- 2.7 WATCHLIST + PRICE ALERTS
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS user_watchlists (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  miner_id TEXT NOT NULL REFERENCES miners(id) ON DELETE CASCADE,
  price_alert_below NUMERIC(12, 2),
  alert_currency TEXT DEFAULT 'USD',
  notify_new_vendor BOOLEAN DEFAULT true,
  notify_price_drop BOOLEAN DEFAULT true,
  last_alert_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, miner_id)
);

CREATE INDEX IF NOT EXISTS idx_watchlist_user ON user_watchlists(user_id);
CREATE INDEX IF NOT EXISTS idx_watchlist_miner ON user_watchlists(miner_id);

-- --------------------------------------------------------------------------
-- 2.8 MERCHANT TRUST SCORES
-- --------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS merchant_trust_scores (
  merchant_id UUID PRIMARY KEY REFERENCES merchant_accounts(id) ON DELETE CASCADE,
  account_age_score NUMERIC(3, 1) DEFAULT 0,
  verified_sales_score NUMERIC(3, 1) DEFAULT 0,
  api_stability_score NUMERIC(3, 1) DEFAULT 0,
  response_time_score NUMERIC(3, 1) DEFAULT 0,
  admin_adjustment NUMERIC(3, 1) DEFAULT 0,
  total_score NUMERIC(3, 1) GENERATED ALWAYS AS (
    LEAST(5.0, GREATEST(0.0,
      (account_age_score + verified_sales_score + api_stability_score + response_time_score) / 4.0
      + admin_adjustment
    ))
  ) STORED,
  label TEXT GENERATED ALWAYS AS (
    CASE
      WHEN (account_age_score + verified_sales_score + api_stability_score + response_time_score) / 4.0 + admin_adjustment >= 4.0 THEN 'Top Vendor'
      WHEN (account_age_score + verified_sales_score + api_stability_score + response_time_score) / 4.0 + admin_adjustment >= 2.5 THEN 'Verified'
      ELSE 'New'
    END
  ) STORED,
  updated_at TIMESTAMPTZ DEFAULT now()
);


-- ############################################################################
-- SECTION 3: MERCHANT RLS POLICIES (from 00005_merchant_rls.sql)
-- RLS policies for all Phase 2 merchant system tables
-- ############################################################################

-- Note: CREATE POLICY does not support IF NOT EXISTS in PostgreSQL.
-- If any of these policies already exist, this transaction will roll back.
-- To re-run safely, you must DROP existing policies first.

-- --------------------------------------------------------------------------
-- 3.1 MERCHANT ACCOUNTS RLS
-- --------------------------------------------------------------------------

ALTER TABLE merchant_accounts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users read own merchant"
  ON merchant_accounts FOR SELECT
  USING (user_id = auth.uid() OR is_admin());

CREATE POLICY "Users create merchant"
  ON merchant_accounts FOR INSERT
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Users update own merchant"
  ON merchant_accounts FOR UPDATE
  USING (user_id = auth.uid() OR is_admin());

CREATE POLICY "Admin full access merchants"
  ON merchant_accounts FOR DELETE
  USING (is_admin());

-- --------------------------------------------------------------------------
-- 3.2 MERCHANT TEAM MEMBERS RLS
-- --------------------------------------------------------------------------

ALTER TABLE merchant_team_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Team members read own team"
  ON merchant_team_members FOR SELECT
  USING (
    merchant_id IN (SELECT id FROM merchant_accounts WHERE user_id = auth.uid())
    OR is_admin()
  );

CREATE POLICY "Merchant admin manage team"
  ON merchant_team_members FOR ALL
  USING (
    merchant_id IN (SELECT id FROM merchant_accounts WHERE user_id = auth.uid())
    OR is_admin()
  );

-- --------------------------------------------------------------------------
-- 3.3 MERCHANT OFFERS RLS
-- --------------------------------------------------------------------------

ALTER TABLE merchant_offers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read active offers"
  ON merchant_offers FOR SELECT
  USING (is_active = true);

CREATE POLICY "Merchant manage own offers"
  ON merchant_offers FOR ALL
  USING (
    merchant_id IN (SELECT id FROM merchant_accounts WHERE user_id = auth.uid())
    OR is_admin()
  );

-- --------------------------------------------------------------------------
-- 3.4 PRICE HISTORY RLS
-- --------------------------------------------------------------------------

ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read prices"
  ON price_history FOR SELECT
  USING (true);

-- --------------------------------------------------------------------------
-- 3.5 LEAD REQUESTS RLS
-- --------------------------------------------------------------------------

ALTER TABLE lead_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can create lead"
  ON lead_requests FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Merchants read leads for their miners"
  ON lead_requests FOR SELECT
  USING (
    miner_id IN (
      SELECT miner_id FROM merchant_offers
      WHERE merchant_id IN (SELECT id FROM merchant_accounts WHERE user_id = auth.uid())
    )
    OR is_admin()
  );

-- --------------------------------------------------------------------------
-- 3.6 LEAD RESPONSES RLS
-- --------------------------------------------------------------------------

ALTER TABLE lead_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Merchants manage own responses"
  ON lead_responses FOR ALL
  USING (
    merchant_id IN (SELECT id FROM merchant_accounts WHERE user_id = auth.uid())
    OR is_admin()
  );

-- --------------------------------------------------------------------------
-- 3.7 WATCHLISTS RLS
-- --------------------------------------------------------------------------

ALTER TABLE user_watchlists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own watchlist"
  ON user_watchlists FOR ALL
  USING (user_id = auth.uid());

-- --------------------------------------------------------------------------
-- 3.8 TRUST SCORES RLS
-- --------------------------------------------------------------------------

ALTER TABLE merchant_trust_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read trust scores"
  ON merchant_trust_scores FOR SELECT
  USING (true);

CREATE POLICY "Admin manage trust scores"
  ON merchant_trust_scores FOR ALL
  USING (is_admin());


-- ############################################################################
-- SECTION 4: LEAD REQUEST HASHES (from 00006_lead_request_hashes.sql)
-- Adds email_hash and ip_hash columns to lead_requests for rate limiting
-- ############################################################################

ALTER TABLE lead_requests ADD COLUMN IF NOT EXISTS email_hash TEXT;
ALTER TABLE lead_requests ADD COLUMN IF NOT EXISTS ip_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_lead_requests_email_hash ON lead_requests(email_hash);
CREATE INDEX IF NOT EXISTS idx_lead_requests_ip_hash ON lead_requests(ip_hash);


-- ============================================================================
-- TRANSACTION COMPLETE
-- If any statement above failed, ALL changes are rolled back automatically.
-- ============================================================================

COMMIT;
