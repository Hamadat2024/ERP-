-- 0009_enterprise_m15_and_migration_batches.sql
-- Stage 6 Enterprise (M15 Group Consolidation, FX Rates, Intercompany Eliminations, Enterprise SSO)
-- Stage 7 Release Readiness (MIG 001 Opening Balance Migration Batches & Reconciliation)

CREATE TABLE IF NOT EXISTS erp.exchange_rates (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  from_currency TEXT NOT NULL,
  to_currency TEXT NOT NULL,
  rate NUMERIC(20, 10) NOT NULL CHECK (rate > 0),
  rate_date DATE NOT NULL,
  rate_source TEXT NOT NULL DEFAULT 'treasury_approved',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, from_currency, to_currency, rate_date)
);

CREATE TABLE IF NOT EXISTS erp.intercompany_eliminations (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  from_entity_id UUID NOT NULL,
  to_entity_id UUID NOT NULL,
  elimination_type TEXT NOT NULL CHECK (elimination_type IN ('ar_ap_balance', 'revenue_expense')),
  group_currency TEXT NOT NULL,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  period_code TEXT NOT NULL,
  description TEXT NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT chk_ic_distinct_entities CHECK (from_entity_id <> to_entity_id),
  CONSTRAINT fk_ic_from FOREIGN KEY (tenant_id, from_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_ic_to FOREIGN KEY (tenant_id, to_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.sso_providers (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  provider_name TEXT NOT NULL,
  protocol TEXT NOT NULL CHECK (protocol IN ('oidc', 'saml')),
  issuer_url TEXT NOT NULL,
  client_id TEXT NOT NULL,
  allowed_domains JSONB NOT NULL DEFAULT '[]'::jsonb,
  enforce_sso BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, provider_name)
);

CREATE TABLE IF NOT EXISTS erp.migration_batches (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  batch_key TEXT NOT NULL,
  dataset_type TEXT NOT NULL CHECK (dataset_type IN ('opening_balances', 'stock_opening')),
  status TEXT NOT NULL CHECK (status IN ('dry_run_passed', 'dry_run_failed', 'committed')),
  row_count INT NOT NULL DEFAULT 0,
  total_debit NUMERIC(20, 6) NOT NULL DEFAULT 0,
  total_credit NUMERIC(20, 6) NOT NULL DEFAULT 0,
  errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  posted_journal_id UUID NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, batch_key),
  CONSTRAINT fk_mig_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'exchange_rates',
    'intercompany_eliminations',
    'sso_providers',
    'migration_batches'
  ]
  LOOP
    EXECUTE format('ALTER TABLE erp.%I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('ALTER TABLE erp.%I FORCE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_policy ON erp.%I', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_policy ON erp.%I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)',
      tbl
    );
  END LOOP;
END
$$;

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA erp TO erp_runtime;
