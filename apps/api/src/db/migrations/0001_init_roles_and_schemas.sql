-- 0001_init_roles_and_schemas.sql
-- Stage 1 Foundation: Separate control-plane and tenant-plane schemas + non-owner runtime role

CREATE SCHEMA IF NOT EXISTS control;
CREATE SCHEMA IF NOT EXISTS erp;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_runtime') THEN
    CREATE ROLE erp_runtime NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA control TO erp_runtime;
GRANT USAGE ON SCHEMA erp TO erp_runtime;

CREATE TABLE IF NOT EXISTS control.schema_migrations (
  version TEXT PRIMARY KEY,
  checksum TEXT NOT NULL,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
