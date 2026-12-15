-- 0003_tenant_foundation_rls.sql
-- Stage 1 Foundation: Tenant ERP Schema with Tenant-Aware Composite FKs & PostgreSQL FORCE ROW LEVEL SECURITY

CREATE TABLE IF NOT EXISTS erp.legal_entities (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  country_code TEXT NOT NULL,
  functional_currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS erp.branches (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code),
  CONSTRAINT fk_branches_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.departments (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code),
  CONSTRAINT fk_departments_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.tenant_roles (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  role_key TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  is_system BOOLEAN NOT NULL DEFAULT FALSE,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, role_key)
);

CREATE TABLE IF NOT EXISTS erp.tenant_memberships (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  user_id UUID NOT NULL,
  role_id UUID NOT NULL,
  seat_class TEXT NOT NULL DEFAULT 'internal_user' CHECK (seat_class IN ('internal_user', 'employee_self_service', 'portal_party')),
  entity_scope JSONB NOT NULL DEFAULT '["*"]'::jsonb,
  branch_scope JSONB NOT NULL DEFAULT '["*"]'::jsonb,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deactivated')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, user_id),
  CONSTRAINT fk_membership_role FOREIGN KEY (tenant_id, role_id)
    REFERENCES erp.tenant_roles (tenant_id, id) ON DELETE RESTRICT
);

-- Stage 1 Foundation Employee Directory (used for RLS isolation & server-side sensitive field masking verification)
CREATE TABLE IF NOT EXISTS erp.employee_records (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  employee_code TEXT NOT NULL,
  full_name_en TEXT NOT NULL,
  full_name_ar TEXT NOT NULL,
  job_title TEXT NOT NULL,
  base_salary NUMERIC(20, 6) NOT NULL,
  currency TEXT NOT NULL,
  bank_iban TEXT NOT NULL,
  national_id TEXT NOT NULL,
  medical_notes TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, employee_code),
  CONSTRAINT fk_employee_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.export_jobs (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  requested_by UUID NOT NULL,
  dataset TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('queued', 'completed', 'denied', 'failed')),
  row_count INT NOT NULL DEFAULT 0,
  payload JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS erp.audit_events (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  actual_actor_id UUID NULL,
  effective_actor_id UUID NULL,
  support_grant_id UUID NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  correlation_id TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id)
);

-- Enable & Force PostgreSQL Row Level Security on every tenant table (TECH SEC 001)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'legal_entities',
    'branches',
    'departments',
    'tenant_roles',
    'tenant_memberships',
    'employee_records',
    'export_jobs',
    'audit_events'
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
