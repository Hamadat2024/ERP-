-- 0005_core_erp_m01_m04.sql
-- Stage 3 Core ERP: M01 Finance, M02 CRM/Sales, M03 Procurement, M04 Inventory
-- Every table is tenant-scoped with composite FKs (tenant_id, id) and FORCE ROW LEVEL SECURITY.

-- ============================================================
-- M01 FINANCE & ACCOUNTING
-- ============================================================

CREATE TABLE IF NOT EXISTS erp.accounts (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('asset', 'liability', 'equity', 'revenue', 'expense')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, code),
  CONSTRAINT fk_accounts_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.fiscal_periods (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  period_code TEXT NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  closed_at TIMESTAMPTZ NULL,
  closed_by UUID NULL,
  reopen_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, period_code),
  CONSTRAINT chk_period_dates CHECK (end_date >= start_date),
  CONSTRAINT fk_periods_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.journals (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  journal_number TEXT NOT NULL,
  posting_date DATE NOT NULL,
  currency TEXT NOT NULL,
  description TEXT NOT NULL,
  source_type TEXT NOT NULL,
  source_id UUID NOT NULL,
  posting_purpose TEXT NOT NULL DEFAULT 'standard',
  reversed_journal_id UUID NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'posted')),
  total_debit NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (total_debit >= 0),
  total_credit NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (total_credit >= 0),
  posted_by UUID NULL,
  posted_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, legal_entity_id, journal_number),
  -- FIN 003 / AT05: Unique source posting prevents duplicate journals for the same source
  UNIQUE (tenant_id, legal_entity_id, source_type, source_id, posting_purpose),
  CONSTRAINT fk_journals_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.journal_lines (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  journal_id UUID NOT NULL,
  account_id UUID NOT NULL,
  description TEXT NULL,
  debit NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (debit >= 0),
  credit NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (credit >= 0),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT chk_line_nonzero CHECK ((debit > 0 AND credit = 0) OR (credit > 0 AND debit = 0)),
  CONSTRAINT fk_jline_journal FOREIGN KEY (tenant_id, journal_id)
    REFERENCES erp.journals (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_jline_account FOREIGN KEY (tenant_id, account_id)
    REFERENCES erp.accounts (tenant_id, id) ON DELETE RESTRICT
);

-- FIN 002 / AT05: Immutable posted journals trigger
CREATE OR REPLACE FUNCTION erp.prevent_posted_journal_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.status = 'posted' THEN
    RAISE EXCEPTION 'Posted journals are immutable (FIN 002); create a linked reversal instead';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_posted_journals ON erp.journals;
CREATE TRIGGER trg_immutable_posted_journals
  BEFORE UPDATE OR DELETE ON erp.journals
  FOR EACH ROW
  EXECUTE FUNCTION erp.prevent_posted_journal_mutation();

-- ============================================================
-- M04 INVENTORY & WAREHOUSE
-- ============================================================

CREATE TABLE IF NOT EXISTS erp.warehouses (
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
  CONSTRAINT fk_warehouses_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.items (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  sku TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  uom TEXT NOT NULL DEFAULT 'EA',
  standard_price NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (standard_price >= 0),
  track_lots BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, sku)
);

CREATE TABLE IF NOT EXISTS erp.stock_balances (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  item_id UUID NOT NULL,
  on_hand_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (on_hand_qty >= 0),
  reserved_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  avg_unit_cost NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (avg_unit_cost >= 0),
  total_value NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (total_value >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, warehouse_id, item_id),
  CONSTRAINT chk_stock_reserved_le_onhand CHECK (reserved_qty <= on_hand_qty),
  CONSTRAINT fk_sb_warehouse FOREIGN KEY (tenant_id, warehouse_id)
    REFERENCES erp.warehouses (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_sb_item FOREIGN KEY (tenant_id, item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.stock_moves (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  item_id UUID NOT NULL,
  move_type TEXT NOT NULL CHECK (move_type IN ('receipt', 'issue', 'return', 'adjustment')),
  quantity NUMERIC(20, 6) NOT NULL CHECK (quantity > 0),
  unit_cost NUMERIC(20, 6) NOT NULL CHECK (unit_cost >= 0),
  total_cost NUMERIC(20, 6) NOT NULL CHECK (total_cost >= 0),
  source_type TEXT NOT NULL,
  source_id UUID NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_sm_warehouse FOREIGN KEY (tenant_id, warehouse_id)
    REFERENCES erp.warehouses (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_sm_item FOREIGN KEY (tenant_id, item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.stock_reservations (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  item_id UUID NOT NULL,
  source_type TEXT NOT NULL,
  source_id UUID NOT NULL,
  quantity NUMERIC(20, 6) NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'fulfilled', 'released')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT fk_sr_warehouse FOREIGN KEY (tenant_id, warehouse_id)
    REFERENCES erp.warehouses (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_sr_item FOREIGN KEY (tenant_id, item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

-- ============================================================
-- M02 CRM & SALES + M03 PROCUREMENT
-- ============================================================

CREATE TABLE IF NOT EXISTS erp.parties (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  party_type TEXT NOT NULL CHECK (party_type IN ('customer', 'supplier', 'both')),
  code TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  email TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS erp.sales_orders (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  party_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  order_number TEXT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('draft', 'approved', 'partially_delivered', 'delivered', 'invoiced', 'closed', 'canceled')),
  total_amount NUMERIC(20, 6) NOT NULL DEFAULT 0,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, order_number),
  CONSTRAINT fk_so_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_so_party FOREIGN KEY (tenant_id, party_id)
    REFERENCES erp.parties (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_so_warehouse FOREIGN KEY (tenant_id, warehouse_id)
    REFERENCES erp.warehouses (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.sales_order_lines (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  sales_order_id UUID NOT NULL,
  item_id UUID NOT NULL,
  ordered_qty NUMERIC(20, 6) NOT NULL CHECK (ordered_qty > 0),
  delivered_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (delivered_qty >= 0),
  returned_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (returned_qty >= 0),
  unit_price NUMERIC(20, 6) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(20, 6) NOT NULL CHECK (line_total >= 0),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT chk_so_deliv CHECK (delivered_qty <= ordered_qty),
  CONSTRAINT chk_so_return CHECK (returned_qty <= delivered_qty),
  CONSTRAINT fk_sol_order FOREIGN KEY (tenant_id, sales_order_id)
    REFERENCES erp.sales_orders (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_sol_item FOREIGN KEY (tenant_id, item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.purchase_orders (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  party_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  po_number TEXT NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'approved' CHECK (status IN ('draft', 'approved', 'partially_received', 'received', 'closed', 'canceled')),
  total_amount NUMERIC(20, 6) NOT NULL DEFAULT 0,
  price_tolerance_pct NUMERIC(10, 4) NOT NULL DEFAULT 2.0000,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, po_number),
  CONSTRAINT fk_po_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_po_party FOREIGN KEY (tenant_id, party_id)
    REFERENCES erp.parties (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_po_warehouse FOREIGN KEY (tenant_id, warehouse_id)
    REFERENCES erp.warehouses (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.purchase_order_lines (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  purchase_order_id UUID NOT NULL,
  item_id UUID NOT NULL,
  ordered_qty NUMERIC(20, 6) NOT NULL CHECK (ordered_qty > 0),
  received_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  billed_qty NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (billed_qty >= 0),
  unit_price NUMERIC(20, 6) NOT NULL CHECK (unit_price >= 0),
  line_total NUMERIC(20, 6) NOT NULL CHECK (line_total >= 0),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  CONSTRAINT chk_po_recv CHECK (received_qty <= ordered_qty),
  CONSTRAINT fk_pol_order FOREIGN KEY (tenant_id, purchase_order_id)
    REFERENCES erp.purchase_orders (tenant_id, id) ON DELETE CASCADE,
  CONSTRAINT fk_pol_item FOREIGN KEY (tenant_id, item_id)
    REFERENCES erp.items (tenant_id, id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS erp.supplier_bills (
  id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  legal_entity_id UUID NOT NULL,
  purchase_order_id UUID NOT NULL,
  party_id UUID NOT NULL,
  bill_number TEXT NOT NULL,
  currency TEXT NOT NULL,
  billed_qty NUMERIC(20, 6) NOT NULL CHECK (billed_qty > 0),
  billed_unit_price NUMERIC(20, 6) NOT NULL CHECK (billed_unit_price >= 0),
  total_amount NUMERIC(20, 6) NOT NULL CHECK (total_amount >= 0),
  match_status TEXT NOT NULL CHECK (match_status IN ('matched', 'match_exception', 'exception_resolved')),
  payment_status TEXT NOT NULL CHECK (payment_status IN ('ready_for_payment', 'held_pending_resolution', 'paid')),
  exception_reason TEXT NULL,
  resolved_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (id),
  UNIQUE (tenant_id, id),
  UNIQUE (tenant_id, bill_number),
  CONSTRAINT fk_sbill_entity FOREIGN KEY (tenant_id, legal_entity_id)
    REFERENCES erp.legal_entities (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_sbill_po FOREIGN KEY (tenant_id, purchase_order_id)
    REFERENCES erp.purchase_orders (tenant_id, id) ON DELETE RESTRICT,
  CONSTRAINT fk_sbill_party FOREIGN KEY (tenant_id, party_id)
    REFERENCES erp.parties (tenant_id, id) ON DELETE RESTRICT
);

-- Enable & Force PostgreSQL Row Level Security on every Stage 3 table
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'accounts',
    'fiscal_periods',
    'journals',
    'journal_lines',
    'warehouses',
    'items',
    'stock_balances',
    'stock_moves',
    'stock_reservations',
    'parties',
    'sales_orders',
    'sales_order_lines',
    'purchase_orders',
    'purchase_order_lines',
    'supplier_bills'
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
