-- 0002_control_plane.sql
-- Stage 1 Foundation: Provider Control Plane (Identity, Catalogue, Subscriptions, Entitlements, Quotas, Support Grants, Audit)

CREATE TABLE IF NOT EXISTS control.users (
  id UUID PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'deactivated', 'locked')),
  mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_before TIMESTAMPTZ NOT NULL DEFAULT '1970-01-01T00:00:00Z',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.sessions (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES control.users(id) ON DELETE CASCADE,
  audience TEXT NOT NULL CHECK (audience IN ('provider', 'tenant')),
  tenant_id UUID NULL,
  refresh_token_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON control.sessions(user_id);

CREATE TABLE IF NOT EXISTS control.provider_roles (
  role_key TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  permissions JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE TABLE IF NOT EXISTS control.provider_memberships (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE REFERENCES control.users(id) ON DELETE CASCADE,
  role_key TEXT NOT NULL REFERENCES control.provider_roles(role_key),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'revoked')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Module Catalogue (separates engineering readiness from commercial availability)
CREATE TABLE IF NOT EXISTS control.modules (
  module_key TEXT PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  readiness TEXT NOT NULL DEFAULT 'not_started' CHECK (readiness IN ('not_started', 'in_progress', 'verified', 'ready')),
  commercial_availability TEXT NOT NULL DEFAULT 'unavailable' CHECK (commercial_availability IN ('unavailable', 'preview', 'ga')),
  target_release TEXT NOT NULL,
  requires_country_pack BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS control.module_dependencies (
  module_key TEXT NOT NULL REFERENCES control.modules(module_key) ON DELETE CASCADE,
  depends_on_module_key TEXT NOT NULL REFERENCES control.modules(module_key) ON DELETE RESTRICT,
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY (module_key, depends_on_module_key)
);

CREATE TABLE IF NOT EXISTS control.features (
  feature_key TEXT PRIMARY KEY,
  module_key TEXT NOT NULL REFERENCES control.modules(module_key) ON DELETE CASCADE,
  description_en TEXT NOT NULL,
  description_ar TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS control.kill_switches (
  feature_key TEXT PRIMARY KEY,
  is_disabled BOOLEAN NOT NULL DEFAULT FALSE,
  reason TEXT NOT NULL DEFAULT '',
  updated_by UUID NULL REFERENCES control.users(id),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Versioned Plans & Prices (BRD PKG 001: Published versions are immutable)
CREATE TABLE IF NOT EXISTS control.plans (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  audience TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS control.plan_versions (
  id UUID PRIMARY KEY,
  plan_id UUID NOT NULL REFERENCES control.plans(id) ON DELETE RESTRICT,
  version_number INT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  trial_days INT NOT NULL DEFAULT 14 CHECK (trial_days >= 0),
  grace_days INT NOT NULL DEFAULT 7 CHECK (grace_days >= 0),
  included_modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  included_features JSONB NOT NULL DEFAULT '[]'::jsonb,
  quotas JSONB NOT NULL DEFAULT '{}'::jsonb,
  effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (plan_id, version_number)
);

CREATE OR REPLACE FUNCTION control.prevent_published_plan_version_mutation()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.is_published = TRUE THEN
    RAISE EXCEPTION 'Published plan_versions are immutable (BRD PKG 001)';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_immutable_plan_versions ON control.plan_versions;
CREATE TRIGGER trg_immutable_plan_versions
  BEFORE UPDATE OR DELETE ON control.plan_versions
  FOR EACH ROW
  EXECUTE FUNCTION control.prevent_published_plan_version_mutation();

CREATE TABLE IF NOT EXISTS control.plan_prices (
  id UUID PRIMARY KEY,
  plan_version_id UUID NOT NULL REFERENCES control.plan_versions(id) ON DELETE RESTRICT,
  currency TEXT NOT NULL,
  billing_interval TEXT NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
  amount NUMERIC(20, 6) NOT NULL CHECK (amount >= 0),
  UNIQUE (plan_version_id, currency, billing_interval)
);

-- Tenants & Subscriptions
CREATE TABLE IF NOT EXISTS control.tenants (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  country_code TEXT NOT NULL,
  billing_currency TEXT NOT NULL,
  terms_version TEXT NOT NULL,
  onboarding_idempotency_key TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'trial' CHECK (status IN ('trial', 'pending_payment', 'active', 'past_due', 'grace', 'suspended', 'canceled', 'expired')),
  entitlement_revision INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.contracts (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  plan_version_id UUID NOT NULL REFERENCES control.plan_versions(id) ON DELETE RESTRICT,
  billing_currency TEXT NOT NULL,
  billing_interval TEXT NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
  contracted_price NUMERIC(20, 6) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('trial', 'pending_payment', 'active', 'past_due', 'grace', 'suspended', 'canceled', 'expired')),
  trial_ends_at TIMESTAMPTZ NULL,
  current_period_start TIMESTAMPTZ NOT NULL,
  current_period_end TIMESTAMPTZ NOT NULL,
  revision INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.subscription_states (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  contract_id UUID NOT NULL REFERENCES control.contracts(id) ON DELETE RESTRICT,
  previous_state TEXT NULL,
  new_state TEXT NOT NULL,
  reason TEXT NOT NULL,
  actor_id UUID NULL REFERENCES control.users(id),
  effective_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.entitlement_snapshots (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE RESTRICT,
  source_contract_id UUID NOT NULL REFERENCES control.contracts(id) ON DELETE RESTRICT,
  revision INT NOT NULL,
  modules JSONB NOT NULL DEFAULT '[]'::jsonb,
  features JSONB NOT NULL DEFAULT '[]'::jsonb,
  valid_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  valid_to TIMESTAMPTZ NULL,
  UNIQUE (tenant_id, revision)
);

-- Atomic Quota Buckets & Seat Reservations (ENT 004 / AT07)
CREATE TABLE IF NOT EXISTS control.quota_buckets (
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE CASCADE,
  resource_key TEXT NOT NULL,
  limit_value INT NOT NULL CHECK (limit_value >= 0),
  used_value INT NOT NULL DEFAULT 0 CHECK (used_value >= 0),
  reserved_value INT NOT NULL DEFAULT 0 CHECK (reserved_value >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (tenant_id, resource_key),
  CONSTRAINT chk_quota_capacity CHECK (used_value + reserved_value <= limit_value)
);

CREATE TABLE IF NOT EXISTS control.seat_reservations (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE CASCADE,
  invitee_email TEXT NOT NULL,
  role_key TEXT NOT NULL,
  seat_class TEXT NOT NULL CHECK (seat_class IN ('internal_user', 'employee_self_service', 'portal_party')),
  idempotency_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved', 'accepted', 'expired', 'revoked')),
  invited_by UUID NOT NULL REFERENCES control.users(id),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, idempotency_key)
);

-- Scoped, Expiring Support Grants (TECH SEC 001)
CREATE TABLE IF NOT EXISTS control.support_grants (
  id UUID PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES control.tenants(id) ON DELETE CASCADE,
  provider_user_id UUID NOT NULL REFERENCES control.users(id),
  approved_by_user_id UUID NOT NULL REFERENCES control.users(id),
  reason TEXT NOT NULL,
  permission_scope JSONB NOT NULL DEFAULT '[]'::jsonb,
  read_only BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS control.audit_events (
  id UUID PRIMARY KEY,
  tenant_id UUID NULL,
  actual_actor_id UUID NULL,
  effective_actor_id UUID NULL,
  support_grant_id UUID NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NULL,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  reason TEXT NULL,
  correlation_id TEXT NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA control TO erp_runtime;
