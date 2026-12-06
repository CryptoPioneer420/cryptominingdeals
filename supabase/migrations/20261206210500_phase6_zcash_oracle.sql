-- Supabase Migration: 20261206210500_phase6_zcash_oracle.sql
-- Phase 6: Add Zcash (ZEC / Equihash) price, difficulty, block reward, height, and nethash to oracle_snapshots

ALTER TABLE public.oracle_snapshots
  ADD COLUMN IF NOT EXISTS zec_price_usd NUMERIC,
  ADD COLUMN IF NOT EXISTS zec_difficulty NUMERIC,
  ADD COLUMN IF NOT EXISTS zec_block_reward NUMERIC,
  ADD COLUMN IF NOT EXISTS zec_block_height BIGINT,
  ADD COLUMN IF NOT EXISTS zec_nethash NUMERIC;
