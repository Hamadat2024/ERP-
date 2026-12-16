-- 0011_public_conversion_leads.sql
-- Public Homepage Conversion Persistence: Demo Requests & Contact Enquiries
-- Stored in control schema; isolated from tenant ERP data.

CREATE TABLE IF NOT EXISTS control.demo_requests (
  id UUID PRIMARY KEY,
  full_name TEXT NOT NULL,
  work_email TEXT NOT NULL,
  company_name TEXT NOT NULL,
  country TEXT NOT NULL,
  company_size TEXT NOT NULL,
  plan_code TEXT,
  billing_interval TEXT,
  interested_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  message TEXT,
  phone TEXT,
  locale TEXT NOT NULL DEFAULT 'en',
  source_cta TEXT,
  idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.contact_enquiries (
  id UUID PRIMARY KEY,
  full_name TEXT NOT NULL,
  work_email TEXT NOT NULL,
  company_name TEXT,
  topic TEXT NOT NULL,
  message TEXT NOT NULL,
  locale TEXT NOT NULL DEFAULT 'en',
  idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'received',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_demo_requests_created_at ON control.demo_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_enquiries_created_at ON control.contact_enquiries (created_at DESC);

GRANT SELECT, INSERT ON control.demo_requests TO erp_runtime;
GRANT SELECT, INSERT ON control.contact_enquiries TO erp_runtime;
