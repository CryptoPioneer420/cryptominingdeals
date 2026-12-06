-- Supabase Migration: 20261206190000_phase1_enum_units.sql
-- Phase 1: Extend hashrate_unit enum with Sol/s, kSol/s, MSol/s in its own transaction
-- so subsequent migrations can reference these enum values in immutable expressions.

ALTER TYPE hashrate_unit ADD VALUE IF NOT EXISTS 'Sol/s';
ALTER TYPE hashrate_unit ADD VALUE IF NOT EXISTS 'kSol/s';
ALTER TYPE hashrate_unit ADD VALUE IF NOT EXISTS 'MSol/s';
