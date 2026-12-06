-- Supabase Migration: 00003_cashback_tables.sql
-- Cashback system tables: leads, outbound events, claims

-- ============================================================================
-- CASHBACK LEADS TABLE
-- ============================================================================

CREATE TABLE cashback_leads (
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

CREATE INDEX idx_leads_reference ON cashback_leads(reference_id);
CREATE INDEX idx_leads_email_hash ON cashback_leads(email_hash);
CREATE INDEX idx_leads_session ON cashback_leads(session_id);
CREATE INDEX idx_leads_status ON cashback_leads(status);
CREATE INDEX idx_leads_ip_hash ON cashback_leads(ip_hash, created_at DESC);

CREATE TRIGGER cashback_leads_updated_at
  BEFORE UPDATE ON cashback_leads
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- OUTBOUND EVENTS TABLE
-- ============================================================================

CREATE TABLE outbound_events (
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

CREATE INDEX idx_outbound_session ON outbound_events(session_id);
CREATE INDEX idx_outbound_lead ON outbound_events(lead_id);
CREATE INDEX idx_outbound_merchant ON outbound_events(merchant_id);
CREATE INDEX idx_outbound_created ON outbound_events(created_at DESC);

-- ============================================================================
-- CASHBACK CLAIMS TABLE
-- ============================================================================

CREATE TABLE cashback_claims (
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

CREATE INDEX idx_claims_lead ON cashback_claims(lead_id);
CREATE INDEX idx_claims_reference ON cashback_claims(reference_id);
CREATE INDEX idx_claims_status ON cashback_claims(status);
CREATE INDEX idx_claims_created ON cashback_claims(created_at DESC);

CREATE TRIGGER cashback_claims_updated_at
  BEFORE UPDATE ON cashback_claims
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- RLS POLICIES
-- ============================================================================

ALTER TABLE cashback_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE outbound_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE cashback_claims ENABLE ROW LEVEL SECURITY;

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
