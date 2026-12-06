-- Supabase Migration: 00005_merchant_rls.sql
-- RLS policies for Phase 2 merchant system tables

-- ===== MERCHANT ACCOUNTS =====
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

-- ===== MERCHANT TEAM MEMBERS =====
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

-- ===== MERCHANT OFFERS =====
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

-- ===== PRICE HISTORY =====
ALTER TABLE price_history ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read prices"
  ON price_history FOR SELECT
  USING (true);

-- ===== LEAD REQUESTS =====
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

-- ===== LEAD RESPONSES =====
ALTER TABLE lead_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Merchants manage own responses"
  ON lead_responses FOR ALL
  USING (
    merchant_id IN (SELECT id FROM merchant_accounts WHERE user_id = auth.uid())
    OR is_admin()
  );

-- ===== WATCHLISTS =====
ALTER TABLE user_watchlists ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own watchlist"
  ON user_watchlists FOR ALL
  USING (user_id = auth.uid());

-- ===== TRUST SCORES =====
ALTER TABLE merchant_trust_scores ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read trust scores"
  ON merchant_trust_scores FOR SELECT
  USING (true);

CREATE POLICY "Admin manage trust scores"
  ON merchant_trust_scores FOR ALL
  USING (is_admin());
