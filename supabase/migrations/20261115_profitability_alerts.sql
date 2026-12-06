-- ============================================================================
-- Phase 1.8: Profitability & Break-Even Email Alerts Schema
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.profitability_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL CHECK (position('@' in email) > 1),
  miner_ids TEXT[] NOT NULL CHECK (array_length(miner_ids, 1) >= 1),
  user_electricity_rate_usd NUMERIC(8, 4) NOT NULL CHECK (user_electricity_rate_usd >= 0 AND user_electricity_rate_usd <= 2.0),
  pool_fee_pct NUMERIC(5, 2) NOT NULL DEFAULT 1.50 CHECK (pool_fee_pct >= 0 AND pool_fee_pct <= 25.0),
  trigger_type TEXT NOT NULL CHECK (
    trigger_type IN ('daily_net_profit_gte', 'roi_days_lte', 'turn_profitable')
  ),
  threshold_value NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD', 'EUR', 'GBP', 'CNY')),
  lang TEXT NOT NULL DEFAULT 'de' CHECK (lang IN ('de', 'en')),
  verified_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  unsubscribe_token UUID NOT NULL DEFAULT gen_random_uuid(),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_triggered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profitability_alerts_active
  ON public.profitability_alerts (is_active, verified_opt_in);
