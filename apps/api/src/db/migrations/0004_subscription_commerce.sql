-- 0004_subscription_commerce.sql
-- Stage 2 Subscription Commerce: Provider Invoices, Receipts, Allocations, Credits, Refunds,
-- Disputes, Verified Webhook Inbox, Transactional Outbox, Dunning & Reconciliation (SUB 001-005, PAY 001-004)

ALTER TABLE control.contracts
  ADD COLUMN IF NOT EXISTS grace_ends_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS cancel_at_period_end BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS last_event_occurred_at TIMESTAMPTZ NULL,
  ADD COLUMN IF NOT EXISTS collection_owner_id UUID NULL REFERENCES control.users(id);

CREATE TABLE IF NOT EXISTS control.billing_invoices (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  contract_id UUID NOT NULL REFERENCES control.contracts(id) ON DELETE RESTRICT,
  invoice_number TEXT NOT NULL UNIQUE,
  currency TEXT NOT NULL,
  subtotal_amount NUMERIC(20, 6) NOT NULL CHECK (subtotal_amount >= 0),
  tax_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  discount_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  credit_applied_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (credit_applied_amount >= 0),
  total_amount NUMERIC(20, 6) NOT NULL CHECK (total_amount >= 0),
  paid_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  balance_due NUMERIC(20, 6) NOT NULL CHECK (balance_due >= 0),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('draft', 'open', 'partially_paid', 'paid', 'void', 'disputed')),
  issue_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  due_date TIMESTAMPTZ NOT NULL,
  retry_count INT NOT NULL DEFAULT 0,
  next_retry_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_billing_invoices_tenant ON control.billing_invoices(tenant_id);

CREATE TABLE IF NOT EXISTS control.billing_invoice_lines (
  id UUID PRIMARY KEY,
  invoice_id UUID NOT NULL REFERENCES control.billing_invoices(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  quantity NUMERIC(20, 6) NOT NULL DEFAULT 1,
  unit_price NUMERIC(20, 6) NOT NULL,
  line_total NUMERIC(20, 6) NOT NULL
);

CREATE TABLE IF NOT EXISTS control.receipts (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL,
  provider_payment_id TEXT NULL,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('card_sandbox', 'bank_transfer', 'credit_terms')),
  currency TEXT NOT NULL,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  allocated_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (allocated_amount >= 0),
  refunded_amount NUMERIC(20, 6) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  status TEXT NOT NULL CHECK (status IN ('pending_approval', 'verified', 'rejected', 'disputed')),
  evidence_ref TEXT NULL,
  prepared_by UUID NULL REFERENCES control.users(id),
  approved_by UUID NULL REFERENCES control.users(id),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (provider, provider_payment_id),
  CONSTRAINT chk_receipt_allocated CHECK (allocated_amount <= amount),
  CONSTRAINT chk_receipt_refunded CHECK (refunded_amount <= amount)
);

CREATE TABLE IF NOT EXISTS control.receipt_allocations (
  id UUID PRIMARY KEY,
  receipt_id UUID NOT NULL REFERENCES control.receipts(id) ON DELETE RESTRICT,
  invoice_id UUID NOT NULL REFERENCES control.billing_invoices(id) ON DELETE RESTRICT,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  allocated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.credits (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  invoice_id UUID NULL REFERENCES control.billing_invoices(id) ON DELETE RESTRICT,
  currency TEXT NOT NULL,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_approval' CHECK (status IN ('pending_approval', 'approved', 'applied', 'rejected')),
  prepared_by UUID NOT NULL REFERENCES control.users(id),
  approved_by UUID NULL REFERENCES control.users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.refunds (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  receipt_id UUID NOT NULL REFERENCES control.receipts(id) ON DELETE RESTRICT,
  idempotency_key TEXT NOT NULL UNIQUE,
  provider_refund_id TEXT NULL UNIQUE,
  currency TEXT NOT NULL,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'approved', 'submitted', 'succeeded', 'failed', 'rejected')),
  requested_by UUID NOT NULL REFERENCES control.users(id),
  approved_by UUID NULL REFERENCES control.users(id),
  failure_reason TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.disputes (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  receipt_id UUID NOT NULL REFERENCES control.receipts(id) ON DELETE RESTRICT,
  provider_dispute_id TEXT NOT NULL UNIQUE,
  currency TEXT NOT NULL,
  amount NUMERIC(20, 6) NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL CHECK (status IN ('open', 'won', 'lost', 'reversed')),
  reason TEXT NOT NULL,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ NULL
);

-- Verified Webhook Inbox (PAY 002 / AT03 / AT09)
CREATE TABLE IF NOT EXISTS control.inbox_events (
  id UUID PRIMARY KEY,
  provider TEXT NOT NULL,
  provider_event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  event_occurred_at TIMESTAMPTZ NOT NULL,
  payload JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'processed', 'ignored_stale', 'failed')),
  processing_note TEXT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ NULL,
  UNIQUE (provider, provider_event_id)
);

-- Transactional Outbox (Section 10 Events & Integration Behaviour)
CREATE TABLE IF NOT EXISTS control.outbox_events (
  id UUID PRIMARY KEY,
  event_type TEXT NOT NULL,
  schema_version INT NOT NULL DEFAULT 1,
  tenant_id UUID NULL,
  aggregate_id UUID NOT NULL,
  aggregate_version INT NOT NULL DEFAULT 1,
  correlation_id TEXT NOT NULL,
  payload JSONB NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  dispatched_at TIMESTAMPTZ NULL
);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA control TO erp_runtime;
