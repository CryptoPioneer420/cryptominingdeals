-- Supabase Migration: 00001_initial_schema.sql
-- Initial database schema for CryptoMiningDeals
-- Based on CSV analysis from asicminervalue.com

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================================================
-- ENUMS
-- ============================================================================

CREATE TYPE cooling_type AS ENUM ('air', 'hydro', 'immersion', 'passive');
CREATE TYPE hashrate_unit AS ENUM ('H/s', 'kH/s', 'MH/s', 'GH/s', 'TH/s', 'PH/s', 'EH/s');

-- ============================================================================
-- MINERS TABLE
-- ============================================================================

CREATE TABLE miners (
  id TEXT PRIMARY KEY,  -- Slug: "bitmain-antminer-s21e-xp-hyd-3u"
  full_name TEXT NOT NULL,  -- "Bitmain Antminer S21e XP Hyd 3U"
  manufacturer TEXT NOT NULL,
  model TEXT NOT NULL,  -- "Antminer S21e XP Hyd 3U"
  also_known_as TEXT,  -- Alternative names
  algorithm TEXT NOT NULL,  -- "SHA-256"

  -- Performance specs
  hashrate NUMERIC NOT NULL,
  hashrate_unit hashrate_unit NOT NULL DEFAULT 'TH/s',
  power_watts INTEGER NOT NULL,
  efficiency_jpt NUMERIC GENERATED ALWAYS AS (
    CASE WHEN hashrate > 0 THEN power_watts / hashrate ELSE NULL END
  ) STORED,
  noise_db INTEGER,  -- nullable, many missing

  -- Cooling & Environment
  cooling cooling_type NOT NULL DEFAULT 'air',
  voltage TEXT,  -- "380-415V"
  temp_range TEXT,  -- "20 - 50 °C"
  humidity_range TEXT,  -- "10 - 90 %"

  -- Physical specs
  rack_format TEXT,  -- "3U", null
  interface TEXT,  -- "Ethernet 10/100M"
  weight_grams INTEGER,  -- nullable
  dimensions TEXT,  -- "900 x 486 x 132mm"

  -- Dates & Pricing
  release_date DATE,
  price_usd NUMERIC,  -- Market price (manual or API)

  -- Content
  description TEXT,
  additional_info TEXT,
  firmware_link TEXT,

  -- Image references (own Cloudinary account)
  image_slug TEXT,  -- Public ID: "miners/bitmain/antminer-s21e-xp-hyd-3u"
  original_image_url TEXT,  -- Original source (for re-download)

  -- Source tracking
  source_url TEXT,  -- asicminervalue.com link

  -- Flags
  is_active BOOLEAN DEFAULT true,  -- For filtering old/discontinued models
  is_featured BOOLEAN DEFAULT false,  -- For Dashboard Top-10

  -- Meta
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Trigger to auto-update updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER miners_updated_at
  BEFORE UPDATE ON miners
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- COINS TABLE
-- ============================================================================

CREATE TABLE coins (
  symbol TEXT PRIMARY KEY,  -- "BTC"
  name TEXT NOT NULL,  -- "Bitcoin"
  coingecko_id TEXT,  -- "bitcoin" (for API calls)
  algorithm TEXT,  -- "SHA-256"
  icon_slug TEXT,  -- "coins/btc"

  -- Live price data
  price_usd NUMERIC,  -- Live price (periodically updated)
  price_updated_at TIMESTAMPTZ,

  -- Network data
  block_reward NUMERIC,
  block_time_seconds INTEGER,
  difficulty NUMERIC,
  difficulty_trend TEXT,  -- "stable", "up", "down"

  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TRIGGER coins_updated_at
  BEFORE UPDATE ON coins
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- MINER_COINS JUNCTION TABLE (Many-to-Many)
-- ============================================================================

CREATE TABLE miner_coins (
  miner_id TEXT REFERENCES miners(id) ON DELETE CASCADE,
  coin_symbol TEXT NOT NULL,  -- "BTC", "LTC"
  coin_icon_slug TEXT,  -- "coins/btc"
  PRIMARY KEY (miner_id, coin_symbol)
);

-- ============================================================================
-- MINER_VENDOR_LINKS TABLE (One-to-Many)
-- ============================================================================

CREATE TABLE miner_vendor_links (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  miner_id TEXT REFERENCES miners(id) ON DELETE CASCADE,
  vendor_domain TEXT NOT NULL,  -- "bt-miners.com"
  vendor_name TEXT,  -- Display name (e.g., "BT-Miners")
  url TEXT NOT NULL,
  is_affiliate BOOLEAN DEFAULT false,  -- For cashback feature
  affiliate_commission_percent NUMERIC,  -- For future cashback calculations
  created_at TIMESTAMPTZ DEFAULT now(),

  UNIQUE(miner_id, url)
);

-- ============================================================================
-- HOSTING PROVIDERS TABLE
-- ============================================================================

CREATE TABLE hosting_providers (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  location TEXT NOT NULL,
  country_code TEXT,  -- "US", "DE", "KZ"

  -- Pricing
  price_per_kwh_usd NUMERIC,
  min_power_kw NUMERIC,
  setup_fee_usd NUMERIC,

  -- Capacity
  total_capacity_mw NUMERIC,
  available_capacity_mw NUMERIC,

  -- Features
  cooling_types cooling_type[],  -- Array of supported cooling types
  services TEXT[],  -- ["setup", "monitoring", "repair"]
  certifications TEXT[],  -- ["ISO 27001", "SOC 2"]

  -- Contact
  website_url TEXT,
  contact_email TEXT,

  -- Content
  description TEXT,
  logo_url TEXT,

  is_verified BOOLEAN DEFAULT false,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TRIGGER hosting_providers_updated_at
  BEFORE UPDATE ON hosting_providers
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- EQUIPMENT TABLE (Accessories, Infrastructure)
-- ============================================================================

CREATE TABLE equipment (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  category TEXT NOT NULL,  -- "cooling", "power", "rack", "monitoring"

  -- Specs
  description TEXT,
  specifications JSONB,  -- Flexible specs storage

  -- Compatibility
  compatible_cooling cooling_type[],
  compatible_miners TEXT[],  -- Array of miner IDs

  -- Pricing
  price_usd NUMERIC,
  vendor_url TEXT,

  -- Media
  image_url TEXT,

  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TRIGGER equipment_updated_at
  BEFORE UPDATE ON equipment
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- INDEXES
-- ============================================================================

-- Miners indexes
CREATE INDEX idx_miners_manufacturer ON miners(manufacturer);
CREATE INDEX idx_miners_algorithm ON miners(algorithm);
CREATE INDEX idx_miners_cooling ON miners(cooling);
CREATE INDEX idx_miners_release ON miners(release_date DESC NULLS LAST);
CREATE INDEX idx_miners_hashrate ON miners(hashrate DESC);
CREATE INDEX idx_miners_power ON miners(power_watts);
CREATE INDEX idx_miners_active ON miners(is_active) WHERE is_active = true;
CREATE INDEX idx_miners_featured ON miners(is_featured) WHERE is_featured = true;
CREATE INDEX idx_miners_full_text ON miners USING gin(to_tsvector('english', full_name || ' ' || COALESCE(description, '')));

-- Junction table indexes
CREATE INDEX idx_miner_coins_miner ON miner_coins(miner_id);
CREATE INDEX idx_miner_coins_coin ON miner_coins(coin_symbol);
CREATE INDEX idx_vendor_links_miner ON miner_vendor_links(miner_id);
CREATE INDEX idx_vendor_links_domain ON miner_vendor_links(vendor_domain);

-- Coins indexes
CREATE INDEX idx_coins_algorithm ON coins(algorithm);
CREATE INDEX idx_coins_active ON coins(is_active) WHERE is_active = true;

-- Hosting providers indexes
CREATE INDEX idx_hosting_country ON hosting_providers(country_code);
CREATE INDEX idx_hosting_active ON hosting_providers(is_active) WHERE is_active = true;

-- Equipment indexes
CREATE INDEX idx_equipment_category ON equipment(category);
CREATE INDEX idx_equipment_active ON equipment(is_active) WHERE is_active = true;

-- ============================================================================
-- SEED: Initial coins data (for CoinGecko mapping)
-- ============================================================================

INSERT INTO coins (symbol, name, coingecko_id, algorithm, block_reward, block_time_seconds, difficulty_trend) VALUES
  ('BTC', 'Bitcoin', 'bitcoin', 'SHA-256', 3.125, 600, 'stable'),
  ('LTC', 'Litecoin', 'litecoin', 'Scrypt', 6.25, 150, 'stable'),
  ('DOGE', 'Dogecoin', 'dogecoin', 'Scrypt', 10000, 60, 'stable'),
  ('ETC', 'Ethereum Classic', 'ethereum-classic', 'EtcHash', 2.56, 13, 'stable'),
  ('KAS', 'Kaspa', 'kaspa', 'kHeavyHash', 112, 1, 'up'),
  ('BCH', 'Bitcoin Cash', 'bitcoin-cash', 'SHA-256', 3.125, 600, 'stable'),
  ('BSV', 'Bitcoin SV', 'bitcoin-sv', 'SHA-256', 3.125, 600, 'stable'),
  ('DASH', 'Dash', 'dash', 'X11', 1.55, 150, 'stable'),
  ('ZEC', 'Zcash', 'zcash', 'Equihash', 2.5, 75, 'stable')
ON CONFLICT (symbol) DO NOTHING;
