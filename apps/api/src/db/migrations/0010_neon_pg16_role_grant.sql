-- 0010_neon_pg16_role_grant.sql
-- PostgreSQL 16+ & Neon Postgres compatibility:
-- Ensure the migrator/connection role (e.g., neondb_owner) can execute
-- `SET LOCAL ROLE erp_runtime` inside PgBouncer transaction-pooled sessions.

DO $$
BEGIN
  IF current_user <> 'erp_runtime' AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'erp_runtime') THEN
    EXECUTE format('GRANT erp_runtime TO %I', current_user);
  END IF;
EXCEPTION
  WHEN duplicate_object THEN NULL;
  WHEN insufficient_privilege THEN NULL;
END
$$;
