-- 0008_specialist_erp_m06_m08_m09_m11.sql
-- Stage 5 Specialist ERP: M06 Payroll (Country-Pack Gated), M08 Retail/POS,
-- M09 Manufacturing (BOM, WIP, Output/Scrap), M11 Quality Management (Release Holds).

-- M06 PAYROLL & COUNTRY PACKS
CREATE TABLE IF NOT EXISTS erp.country_packs (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  pack_key TEXT NOT NULL,
  country_code TEXT NOT NULL,
  version TEXT NOT NULL,
  is_validated BOOLEAN NOT NULL DEFAULT FALSE,
  advisor_signoff_ref TEXT NULL,
  social_contrib_pct NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (social_contrib_pct >= 0),
  tax_rate_pct NUMERIC(10, 4) NOT NULL DEFAULT 0 CHECK (tax_rate_pct >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, pack_key, version)
);

CREATE TABLE IF NOT EXISTS erp.payroll_runs (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  country_pack_id UUID NOT NULL,
  period_label TEXT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved', 'posted')),
  total_gross NUMERIC(20, 6) NOT NULL DEFAULT 0,
  total_deductions NUMERIC(20, 6) NOT NULL DEFAULT 0,
  total_net NUMERIC(20, 6) NOT NULL DEFAULT 0,
  prepared_by UUID NOT NULL,
  approved_by UUID NULL,
  posted_journal_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_pr_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_pr_pack FOREIGN KEY (tenant_id, country_pack_id)
    REFERENCES erp.country_packs (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.payslips (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  payroll_run_id UUID NOT NULL,
  employee_id UUID NOT NULL,
  gross_pay NUMERIC(20, 6) NOT NULL CHECK (gross_pay >= 0),
  social_deduction NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (social_deduction >= 0),
  tax_deduction NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (tax_deduction >= 0),
  net_pay NUMERIC(20, 6) NOT NULL CHECK (net_pay >= 0),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_ps_run FOREIGN KEY (tenant_id, payroll_run_id)
    REFERENCES erp.payroll_runs (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_ps_emp FOREIGN KEY (tenant_id, employee_id)
    REFERENCES erp.employee_records (tenant_id, id) ON DELETE RESTRICT
);

-- M09 MANUFACTURING (BOM & PRODUCTION ORDERS)
CREATE TABLE IF NOT EXISTS erp.boms (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  finished_item_id UUID NOT NULL,
  bom_code TEXT NOT NULL,
  version INT NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('draft', 'approved', 'obsolete')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, bom_code, version),
  CONSTRAINT fk_bom_item FOREIGN KEY (tenant_id, finished_item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.bom_components (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  bom_id UUID NOT NULL,
  component_item_id UUID NOT NULL,
  qty_per_unit NUMERIC(20, 6) NOT NULL CHECK (qty_per_unit > 0),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_bc_bom FOREIGN KEY (tenant_id, bom_id)
    REFERENCES erp.boms (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_bc_item FOREIGN KEY (tenant_id, component_item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.production_orders (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  bom_id UUID NOT NULL,
  finished_item_id UUID NOT NULL,
  order_number TEXT NOT NULL,
  planned_qty NUMERIC(20, 6) NOT NULL CHECK (planned_qty > 0),
  output_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (output_qty >= 0),
  scrap_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (scrap_qty >= 0),
  wip_cost NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (wip_cost >= 0),
  unit_production_cost NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (unit_production_cost >= 0),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'in_progress', 'completed', 'released')),
  quality_status TEXT NOT NULL DEFAULT 'pending_qc' CHECK (quality_status IN ('pending_qc', 'hold', 'passed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, order_number),
  CONSTRAINT fk_prod_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_wh FOREIGN KEY (tenant_id, warehouse_id)
    REFERENCES erp.warehouses (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_prod_bom FOREIGN KEY (tenant_id, bom_id)
    REFERENCES erp.boms (tenant_id, id) ON DELETE RESTRICT
);

-- M11 QUALITY MANAGEMENT (RELEASE HOLDS)
CREATE TABLE IF NOT EXISTS erp.quality_checks (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  production_order_id UUID NOT NULL,
  check_number TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'hold' CHECK (status IN ('hold', 'passed', 'rejected')),
  inspector_id UUID NOT NULL,
  findings TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, check_number),
  CONSTRAINT fk_qc_prod FOREIGN KEY (tenant_id, production_order_id)
    REFERENCES erp.production_orders (tenant_id, id) ON DELETE RESTRICT
);

-- M08 RETAIL & POS (ONLINE TRANSACTIONAL BASELINE)
CREATE TABLE IF NOT EXISTS erp.pos_sessions (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  cashier_user_id UUID NOT NULL,
  opening_float NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (opening_float >= 0),
  total_sales NUMERIC(20, 6) NOT NULL DEFAULT 0,
  total_returns NUMERIC(20, 6) NOT NULL DEFAULT 0,
  counted_cash NUMERIC(20, 6) NULL,
  cash_variance NUMERIC(20, 6) NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ NULL,
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_pos_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_pos_wh FOREIGN KEY (tenant_id, warehouse_id)
    REFERENCES erp.warehouses (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.pos_sales (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  session_id UUID NOT NULL,
  item_id UUID NOT NULL,
  sale_type TEXT NOT NULL CHECK (sale_type IN ('sale', 'return')),
  original_sale_id UUID NULL,
  quantity NUMERIC(20, 6) NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(20, 6) NOT NULL CHECK (unit_price >= 0),
  total_amount NUMERIC(20, 6) NOT NULL CHECK (total_amount >= 0),
  journal_id UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_poss_session FOREIGN KEY (tenant_id, session_id)
    REFERENCES erp.pos_sessions (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_poss_item FOREIGN KEY (tenant_id, item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

-- Enable & Force PostgreSQL Row Level Security on every Stage 5 table
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'country_packs',
    'payroll_runs',
    'payslips',
    'boms',
    'bom_components',
    'production_orders',
    'quality_checks',
    'pos_sessions',
    'pos_sales'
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
