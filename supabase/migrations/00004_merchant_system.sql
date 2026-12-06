-- Supabase Migration: 00004_merchant_system.sql
-- Phase 2: Merchant system tables

-- ===== MERCHANT ACCOUNTS =====
CREATE TABLE merchant_accounts (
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

CREATE UNIQUE INDEX idx_merchant_user ON merchant_accounts(user_id);

CREATE TRIGGER merchant_accounts_updated_at
  BEFORE UPDATE ON merchant_accounts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ===== TEAM MEMBERS =====
CREATE TABLE merchant_team_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  merchant_id UUID REFERENCES merchant_accounts(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'viewer'
    CHECK (role IN ('admin', 'marketing', 'finance', 'viewer')),
  invited_by UUID,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(merchant_id, user_id)
);

-- ===== MERCHANT OFFERS =====
CREATE TABLE merchant_offers (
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

CREATE INDEX idx_offers_miner ON merchant_offers(miner_id);
CREATE INDEX idx_offers_merchant ON merchant_offers(merchant_id);
CREATE INDEX idx_offers_price ON merchant_offers(price);
CREATE INDEX idx_offers_active ON merchant_offers(is_active) WHERE is_active = true;

CREATE TRIGGER merchant_offers_updated_at
  BEFORE UPDATE ON merchant_offers
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ===== PRICE HISTORY =====
CREATE TABLE price_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  offer_id UUID NOT NULL REFERENCES merchant_offers(id) ON DELETE CASCADE,
  merchant_id UUID NOT NULL,
  miner_id TEXT NOT NULL,
  price NUMERIC(12, 2) NOT NULL,
  currency TEXT NOT NULL,
  recorded_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX idx_price_history_offer ON price_history(offer_id);
CREATE INDEX idx_price_history_miner ON price_history(miner_id, recorded_at DESC);

-- Trigger: Log price changes to history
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

CREATE TRIGGER offer_price_change
  BEFORE UPDATE ON merchant_offers
  FOR EACH ROW EXECUTE FUNCTION log_price_change();

-- ===== LEAD REQUESTS =====
CREATE TABLE lead_requests (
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

CREATE INDEX idx_lead_requests_miner ON lead_requests(miner_id);
CREATE INDEX idx_lead_requests_status ON lead_requests(status);

-- ===== LEAD RESPONSES =====
CREATE TABLE lead_responses (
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

-- ===== WATCHLIST + PRICE ALERTS =====
CREATE TABLE user_watchlists (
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

CREATE INDEX idx_watchlist_user ON user_watchlists(user_id);
CREATE INDEX idx_watchlist_miner ON user_watchlists(miner_id);

-- ===== MERCHANT TRUST SCORES =====
CREATE TABLE merchant_trust_scores (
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
