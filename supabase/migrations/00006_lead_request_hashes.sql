-- Migration: 00006_lead_request_hashes.sql
-- Add hashed email/IP columns for rate limiting on lead_requests

ALTER TABLE lead_requests ADD COLUMN IF NOT EXISTS email_hash TEXT;
ALTER TABLE lead_requests ADD COLUMN IF NOT EXISTS ip_hash TEXT;

CREATE INDEX IF NOT EXISTS idx_lead_requests_email_hash ON lead_requests(email_hash);
CREATE INDEX IF NOT EXISTS idx_lead_requests_ip_hash ON lead_requests(ip_hash);
