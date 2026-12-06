-- Supabase Migration: 00002_rls_policies.sql
-- Row Level Security policies for CryptoMiningDeals

-- ============================================================================
-- ENABLE RLS ON ALL TABLES
-- ============================================================================

ALTER TABLE miners ENABLE ROW LEVEL SECURITY;
ALTER TABLE coins ENABLE ROW LEVEL SECURITY;
ALTER TABLE miner_coins ENABLE ROW LEVEL SECURITY;
ALTER TABLE miner_vendor_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE hosting_providers ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- PUBLIC READ POLICIES
-- Allow anonymous users to read active data
-- ============================================================================

-- Miners: Public can read all active miners
CREATE POLICY "Public can read active miners"
  ON miners
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- Coins: Public can read all active coins
CREATE POLICY "Public can read active coins"
  ON coins
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- Miner Coins: Public can read all miner-coin relationships
CREATE POLICY "Public can read miner coins"
  ON miner_coins
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Miner Vendor Links: Public can read all vendor links
CREATE POLICY "Public can read vendor links"
  ON miner_vendor_links
  FOR SELECT
  TO anon, authenticated
  USING (true);

-- Hosting Providers: Public can read active providers
CREATE POLICY "Public can read active hosting providers"
  ON hosting_providers
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- Equipment: Public can read active equipment
CREATE POLICY "Public can read active equipment"
  ON equipment
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

-- ============================================================================
-- ADMIN WRITE POLICIES
-- Only service_role can write (admin operations via server-side scripts)
-- These policies allow writes for the service_role key only
-- ============================================================================

-- Note: service_role bypasses RLS by default in Supabase
-- The following policies are for authenticated admin users if needed

-- Create admin role check function
CREATE OR REPLACE FUNCTION is_admin()
RETURNS BOOLEAN AS $$
BEGIN
  -- Check if user has admin claim in JWT
  -- This can be set via Supabase Auth custom claims
  RETURN (
    auth.jwt() ->> 'role' = 'admin'
    OR auth.jwt() -> 'app_metadata' ->> 'role' = 'admin'
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Miners: Admin can do all operations
CREATE POLICY "Admin can manage miners"
  ON miners
  FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- Coins: Admin can do all operations
CREATE POLICY "Admin can manage coins"
  ON coins
  FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- Miner Coins: Admin can do all operations
CREATE POLICY "Admin can manage miner coins"
  ON miner_coins
  FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- Miner Vendor Links: Admin can do all operations
CREATE POLICY "Admin can manage vendor links"
  ON miner_vendor_links
  FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- Hosting Providers: Admin can do all operations
CREATE POLICY "Admin can manage hosting providers"
  ON hosting_providers
  FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- Equipment: Admin can do all operations
CREATE POLICY "Admin can manage equipment"
  ON equipment
  FOR ALL
  TO authenticated
  USING (is_admin())
  WITH CHECK (is_admin());

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON POLICY "Public can read active miners" ON miners IS
  'Allow anonymous and authenticated users to read all active miners';

COMMENT ON POLICY "Admin can manage miners" ON miners IS
  'Allow admin users to insert, update, delete miners';

COMMENT ON FUNCTION is_admin() IS
  'Check if current user has admin role in JWT claims';
