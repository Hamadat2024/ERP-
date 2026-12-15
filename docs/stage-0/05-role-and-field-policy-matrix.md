# ERP+ Role & Field Policy Matrix

**Stage:** Stage 0 — Discovery  
**Version:** 1.0  
**Date:** 2026-12-15  
**Related Requirements:** `ENT 001`, `ENT 004`, `TECH SEC 001`, `TECH ENT 001`, `NFR 004`

---

## 1. Central Policy Evaluation Order (`ENT 001`)

Every API request, background worker job, report query, export download, and integration callback evaluates the following **7-step deny-by-default pipeline**:

1. **Identity & Session Validity:** Valid token/session, not revoked (`revoked_at IS NULL`), user active (`status = 'active'`), revocation cache checked (≤ 60s bound; immediate invalidation on deactivation).
2. **Audience Boundary:** Provider endpoints require `aud = 'provider'` and active `provider_membership`. Tenant endpoints require `aud = 'tenant'` and active `tenant_membership` (or an active, unexpired, scoped `support_grant`). Never trust an arbitrary `x-tenant-id` header without membership verification.
3. **Tenant Operation Mode:** Check tenant subscription state (`trial`, `active`, `past_due`, `grace` allow writes; `suspended` blocks writes and allows only explicitly whitelisted billing/read/export routes; `canceled`/`expired` deny operational access except retention export).
4. **Global Kill Switch:** Deny if target feature/action has an active emergency kill switch.
5. **Commercial Entitlement:** Verify active `entitlement_snapshot` grants the required `module_key` and `feature_key` (separate from engineering release flags).
6. **Role, Action & Data Scope:** Verify role permits `action` and actor's `entity_ids` / `branch_ids` / `party_id` scope covers the target record.
7. **Quota Check:** For quota-consuming writes (user invite, entity/branch creation, storage upload), verify and atomically reserve capacity in the same DB transaction.

---

## 2. Provider Roles (Control Plane Only)

| Role Key | Permitted Scope | Restricted Scope |
| :--- | :--- | :--- |
| `provider_super_admin` | Service config, provider roles, tenant lifecycle, kill switches | No default tenant payroll or financial transaction visibility |
| `subscription_manager` | Plans, catalogue versions, effective dates, quotas, module assignments | Cannot mark collections paid or alter tenant ledgers |
| `billing_operator` | Provider invoices, receipts, aging, refund requests | Cannot approve own refund or access tenant business accounts |
| `billing_approver` | Approve credits, refunds, manual bank transfer confirmation | Cannot edit completed processor webhook events |
| `support_agent` | Support tickets, service metadata, approved scoped read-only support sessions | No persistent impersonation or unsupervised bulk exports |
| `service_operator` | Service health, backups, deployment ops | No routine business data browsing |
| `provider_auditor` | Read audit logs and commercial control evidence | No operational writes or secrets |

### Support Grant Rules
- Requires explicit tenant authorisation (or documented break-glass incident policy), mandatory `reason`, `permission_scope`, `expires_at`, and `read_only = true` by default.
- Audit log records both `actual_actor_id` (provider staff) and `effective_actor_id` / `support_grant_id`.
- Automatically denied immediately upon `expires_at` or manual revocation.

---

## 3. Tenant & Portal Roles (Tenant Plane Only)

| Role Key | Permitted Scope | Restricted Scope |
| :--- | :--- | :--- |
| `tenant_owner` | Own tenant subscription, company setup, role delegation within purchased entitlements | Other tenants, provider settings, unpurchased modules |
| `tenant_admin` | Own users, roles, tenant config within purchased entitlements | Payroll values & bank details unless separately granted |
| `finance_manager` | Own entities ledger, period close, statements, payment approval | Provider billing admin, other tenants |
| `accountant` | Invoices, journals, reconciliation in assigned entity | Own approval of controlled payments, locked periods |
| `sales_crm` | Assigned leads, quotations, orders, customer balances (if granted) | Payroll, supplier bank details, unrestricted cost margins |
| `buyer` | Requisitions, suppliers, RFQs, POs in assigned scope | Payment release, employee salary data |
| `warehouse_staff` | Stock, receipts, picking, counts in assigned locations | Cost valuation & margins unless separately granted |
| `hr_officer` | Employee records & leave in assigned org | Salary & bank fields unless `hr.salary.read` / payroll permission granted |
| `payroll_officer` | Salary, benefits, payroll preparation | Approval of own payroll run, unrelated entities |
| `line_manager` | Team leave, time, assigned approvals | Other teams, full payroll register |
| `employee` | Own payslips, leave, profile, expenses | Other employees, approval of own expense |
| `ops_specialist` | Project / production / quality / maintenance assigned records & reports | Unrelated projects, unrestricted finance records |
| `tenant_auditor` | Read selected entity periods & approved exports | Posting, master data edits, role admin |
| `portal_party` | Customer/supplier own linked account documents & requests | Internal notes, costs, other party records |

> Custom roles inherit **no permissions by default** (explicit allowlist only) and can **never** grant capabilities beyond the tenant's purchased entitlements.

---

## 4. Sensitive Field Policy Matrix (Server-Side Serializer Enforcement)

Field restrictions are enforced in **server serializers** before JSON/CSV/report emission; restricted fields are omitted or masked so the browser never receives hidden values.

| Field Class | Example Fields | Default Behaviour | Required Explicit Permission | Applies To |
| :--- | :--- | :--- | :--- | :--- |
| **Salary & Compensation** | `base_salary`, `allowances`, `net_pay` | **Removed (`undefined`)** from payload | `hr.salary.read` (Payroll Officer / explicitly granted Finance/HR) | List, detail, search, export, report, notification |
| **Bank Details** | `bank_iban`, `bank_account_no` | **Masked** (`****1234`) or removed | `finance.bank.read_full` or `hr.bank.read_full` | List, detail, export, report |
| **National Identifiers** | `national_id`, `passport_no`, `tax_id_personal` | **Masked** (`****5678`) | `hr.pii.read_full` | List, detail, search, export, report |
| **Medical Information** | `medical_notes`, `disability_flag` | **Removed** | `hr.medical.read` | All responses & logs |
| **Cost & Margin Data** | `unit_cost`, `gross_margin` | **Removed** for `sales_crm` / `warehouse_staff` | `finance.cost.read` | Sales/inventory APIs & reports |
| **Secrets & Credentials** | `password_hash`, `api_secret`, `webhook_secret` | **Never returned / never logged** | None (write-only / vault-only) | All responses, errors, audit logs |
