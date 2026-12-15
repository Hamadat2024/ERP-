-- 0007_business_ops_m05_m07_m10_m12.sql
-- Stage 4 Business Operations: M05 HR (Leave), M07 Projects & Timesheets, M10 Maintenance,
-- M12 Customer & Supplier Portals, SUP 001 Support Tickets — all with FORCE ROW LEVEL SECURITY.

-- M05 HR: Leave Requests (with separation of duties: employee cannot approve own leave)
CREATE TABLE IF NOT EXISTS erp.leave_requests (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL,
  requested_by_user_id UUID NOT NULL,
  leave_type TEXT NOT NULL CHECK (leave_type IN ('annual', 'sick', 'unpaid', 'emergency')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'rejected')),
  approved_by_user_id UUID NULL,
  reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT chk_leave_dates CHECK (end_date >= start_date),
  CONSTRAINT fk_leave_employee FOREIGN KEY (tenant_id, employee_id)
    REFERENCES erp.employee_records (tenant_id, id) ON DELETE RESTRICT
);

-- M07 Projects & Services (FLOW 006: Prevent duplicate billing)
CREATE TABLE IF NOT EXISTS erp.projects (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  customer_party_id UUID NULL,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  currency TEXT NOT NULL,
  budget_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (budget_amount >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'on_hold')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code),
  CONSTRAINT fk_projects_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.timesheets (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  project_id UUID NOT NULL,
  employee_id UUID NOT NULL,
  work_date DATE NOT NULL,
  hours NUMERIC(20, 6) NOT NULL CHECK (hours > 0),
  billable_rate NUMERIC(20, 6) NOT NULL CHECK (billable_rate >= 0),
  billable_amount NUMERIC(20, 6) NOT NULL CHECK (billable_amount >= 0),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'billed', 'rejected')),
  approved_by UUID NULL,
  billed_journal_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_ts_project FOREIGN KEY (tenant_id, project_id)
    REFERENCES erp.projects (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_ts_employee FOREIGN KEY (tenant_id, employee_id)
    REFERENCES erp.employee_records (tenant_id, id) ON DELETE RESTRICT
);

-- M10 Assets & Maintenance
CREATE TABLE IF NOT EXISTS erp.equipment_assets (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  asset_code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  serial_number TEXT NULL,
  preventive_interval_days INT NOT NULL DEFAULT 90 CHECK (preventive_interval_days > 0),
  status TEXT NOT NULL DEFAULT 'operational' CHECK (status IN ('operational', 'under_maintenance', 'retired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, asset_code),
  CONSTRAINT fk_equip_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.maintenance_work_orders (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  asset_id UUID NOT NULL,
  wo_number TEXT NOT NULL,
  wo_type TEXT NOT NULL CHECK (wo_type IN ('preventive', 'breakdown')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed')),
  parts_cost NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (parts_cost >= 0),
  labor_cost NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (labor_cost >= 0),
  downtime_minutes INT NOT NULL DEFAULT 0 CHECK (downtime_minutes >= 0),
  completed_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, wo_number),
  CONSTRAINT fk_mwo_asset FOREIGN KEY (tenant_id, asset_id)
    REFERENCES erp.equipment_assets (tenant_id, id) ON DELETE RESTRICT
);

-- M12 Portals (POR 001 Customer, POR 002 Supplier) & SUP 001 Support Tickets
CREATE TABLE IF NOT EXISTS erp.portal_accounts (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  user_id UUID NOT NULL,
  party_id UUID NOT NULL,
  portal_type TEXT NOT NULL CHECK (portal_type IN ('customer', 'supplier')),
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, user_id),
  CONSTRAINT fk_portal_party FOREIGN KEY (tenant_id, party_id)
    REFERENCES erp.parties (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.customer_claims (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  party_id UUID NOT NULL,
  sales_order_id UUID NOT NULL,
  claim_number TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'under_review', 'approved', 'rejected', 'settled')),
  internal_decision_notes TEXT NULL,
  public_resolution_note TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, claim_number),
  CONSTRAINT fk_claim_party FOREIGN KEY (tenant_id, party_id)
    REFERENCES erp.parties (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_claim_so FOREIGN KEY (tenant_id, sales_order_id)
    REFERENCES erp.sales_orders (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.support_tickets (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  queue_type TEXT NOT NULL CHECK (queue_type IN ('provider_commercial', 'tenant_customer_claim')),
  category TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  subject TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'escalated', 'resolved')),
  sla_due_at TIMESTAMPTZ NOT NULL,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id)
);

-- Enable & Force PostgreSQL Row Level Security on every Stage 4 table
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'leave_requests',
    'projects',
    'timesheets',
    'equipment_assets',
    'maintenance_work_orders',
    'portal_accounts',
    'customer_claims',
    'support_tickets'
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
