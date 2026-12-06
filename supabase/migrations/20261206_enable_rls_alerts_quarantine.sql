-- Supabase Migration: 20261206_enable_rls_alerts_quarantine.sql
-- Phase 0 Security Hardening:
-- Enable Row Level Security on profitability_alerts (contains PII email addresses)
-- and hydro_spec_quarantine_log. No anon SELECT policies are granted.

ALTER TABLE public.profitability_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hydro_spec_quarantine_log ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'profitability_alerts'
      AND policyname = 'Admin can manage profitability_alerts'
  ) THEN
    CREATE POLICY "Admin can manage profitability_alerts"
      ON public.profitability_alerts
      FOR ALL
      TO authenticated
      USING (is_admin())
      WITH CHECK (is_admin());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'hydro_spec_quarantine_log'
      AND policyname = 'Admin can manage hydro_spec_quarantine_log'
  ) THEN
    CREATE POLICY "Admin can manage hydro_spec_quarantine_log"
      ON public.hydro_spec_quarantine_log
      FOR ALL
      TO authenticated
      USING (is_admin())
      WITH CHECK (is_admin());
  END IF;
END $$;
