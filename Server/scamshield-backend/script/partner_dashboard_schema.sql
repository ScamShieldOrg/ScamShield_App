-- Additive PostgreSQL schema for partner dashboard. No automatic publication/backfill.
BEGIN;
ALTER TABLE confirmed_indicators ADD COLUMN IF NOT EXISTS public_evidence_summary text;
ALTER TABLE confirmed_indicators ADD COLUMN IF NOT EXISTS partner_reviewed_at timestamp;
ALTER TABLE confirmed_indicators ADD COLUMN IF NOT EXISTS partner_reviewed_by bigint REFERENCES users(id);
ALTER TABLE confirmed_indicators ADD COLUMN IF NOT EXISTS version bigint NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS idx_partner_incidents ON confirmed_indicators(impersonated_partner_id,status,confirmed_at);
ALTER TABLE disputes ADD COLUMN IF NOT EXISTS resolution_action varchar(30);
COMMIT;
