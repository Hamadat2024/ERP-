# ERP+ Domain Data Model & Multitenant Isolation Design

**Stage:** Stage 0 — Discovery  
**Version:** 1.0  
**Date:** 2026-12-15  
**Related Requirements:** `TECH SEC 001`, `TECH ENT 001`, `TECH FIN 001`, `TECH PAY 001`, `NFR 004`

---

## 1. Security & Database Isolation Architecture

1. **Two Logical Planes (Separate Schemas & Credentials):**
   - `control` schema: Provider control plane (catalogue, plans, versions, tenants, subscriptions, entitlements, quotas, provider users/roles, provider billing, support grants, audit).
   - `erp` schema: Tenant operational plane (legal entities, branches, departments, tenant memberships/roles, finance, CRM, procurement, inventory, HR/payroll, projects, portals, tenant audit).
2. **Database Roles (No Owner Bypass):**
   - `erp_migrator`: Owns tables and runs DDL migrations only. Never used by the API or workers.
   - `erp_runtime`: `NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`. Granted least-privilege `SELECT, INSERT, UPDATE, DELETE` on application tables.
3. **PostgreSQL Row Level Security (RLS):**
   - Every table in `erp` has `tenant_id UUID NOT NULL` and `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY`.
   - Policy: `tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid`.
   - When `app.tenant_id` is unset or empty, the policy evaluates to `FALSE` (deny by default — zero rows returned, zero rows writable).
   - Every request/worker transaction sets `SET LOCAL app.tenant_id = '<validated_tenant_uuid>'` inside `BEGIN ... COMMIT` so pooled connections automatically reset on transaction end.
4. **Tenant-Aware Composite Foreign Keys:**
   - Every tenant-owned table has `UNIQUE (tenant_id, id)`.
   - All foreign keys between tenant tables reference `(tenant_id, target_id)` so cross-tenant foreign key injection is impossible even at the database constraint layer.
5. **Money & Precision:**
   - All monetary columns use `NUMERIC(20, 6)` (with currency minor-unit rounding rules applied by the domain service); quantities use `NUMERIC(20, 6)`; exchange rates use `NUMERIC(20, 10)`. Never IEEE 754 floats.

---

## 2. Domain Entity Map (All 11 Domains)

| Domain | Schema | Core Tables | Critical Constraints | Stage |
| :--- | :--- | :--- | :--- | :--- |
| **Control catalogue** | `control` | `plans`, `plan_versions`, `plan_prices`, `modules`, `features`, `module_dependencies`, `kill_switches` | Published `plan_versions` immutable (`is_published = true` blocks UPDATE/DELETE); explicit `currency` & `billing_interval` | Stage 1 |
| **Subscriptions** | `control` | `tenants`, `contracts`, `subscription_states`, `entitlement_snapshots`, `quota_buckets`, `seat_reservations` | Effective date history (`valid_from`, `valid_to`), optimistic `revision`, atomic conditional quota updates, unique transition/idempotency keys | Stage 1–2 |
| **Provider billing** | `control` | `billing_invoices`, `billing_invoice_lines`, `receipts`, `receipt_allocations`, `credits`, `refunds`, `disputes` | `NUMERIC` amounts, explicit currency, append-only financial trail, cumulative refund ≤ receipt check | Stage 2 |
| **Identity** | `control` / `erp` | `users`, `provider_roles`, `provider_memberships`, `tenant_memberships`, `tenant_roles`, `role_permissions`, `sessions`, `support_grants` | Unique `(tenant_id, user_id)` membership; separate provider vs tenant auth audiences (`aud`); session revocation timestamps; expiring scoped support grants | Stage 1 |
| **Organisation** | `erp` | `legal_entities`, `branches`, `departments`, `fiscal_periods` | Tenant-scoped composite FKs `(tenant_id, legal_entity_id)`; explicit `functional_currency` | Stage 1 (entities/branches/depts), Stage 3 (periods) |
| **Commercial ERP** | `erp` | `parties`, `items`, `price_lists`, `quotes`, `sales_orders`, `purchase_orders`, `deliveries`, `invoices` | Versioning, line quantities, approved status transitions, partial delivery/billing links | Stage 3 |
| **Inventory** | `erp` | `warehouses`, `locations`, `stock_moves`, `stock_reservations`, `lots`, `serials` | Append-only `stock_moves`, atomic reservation/pick locks, no negative stock by default | Stage 3 |
| **Finance** | `erp` | `accounts`, `journals`, `journal_lines`, `fin_allocations`, `exchange_rates`, `bank_lines` | Balanced debit=credit check, immutable posted journals, locked period enforcement, unique `(tenant_id, legal_entity_id, source_type, source_id, posting_purpose)` | Stage 3 |
| **People** | `erp` | `employees`, `employee_contracts`, `attendance`, `leave_requests`, `payroll_runs`, `payslips` | Field-level permission tags (`salary`, `bank_account`, `national_id`), effective dating, dual approval on payroll | Stage 4–5 |
| **Specialist ERP** | `erp` | `projects`, `timesheets`, `assets`, `boms`, `production_orders`, `quality_checks` | Module dependency enforcement, immutable approved quality/production results | Stage 4–5 |
| **Shared evidence** | `control` / `erp` | `audit_events`, `approvals`, `attachments`, `outbox_events`, `inbox_events`, `background_jobs` | Actual actor + effective actor trace, tenant-scoped object keys, deduplicated `event_id` | Stage 1 (audit/outbox), Stage 2+ (inbox/jobs) |

---

## 3. Stage 1 Physical Tables Implemented Now

In Stage 1, migrations `0001_init_roles_and_schemas.sql`, `0002_control_plane.sql`, and `0003_tenant_foundation_rls.sql` create:
- `control.users`, `control.sessions`, `control.provider_roles`, `control.provider_memberships`
- `control.modules`, `control.module_dependencies`, `control.features`, `control.plans`, `control.plan_versions`, `control.plan_prices`, `control.kill_switches`
- `control.tenants`, `control.contracts`, `control.subscription_states`, `control.entitlement_snapshots`, `control.quota_buckets`, `control.seat_reservations`, `control.support_grants`, `control.audit_events`
- `erp.legal_entities`, `erp.branches`, `erp.departments`, `erp.tenant_roles`, `erp.tenant_memberships`, `erp.employee_records` (Stage 1 foundation fixture table for adversarial field-masking & RLS tests), `erp.audit_events`
