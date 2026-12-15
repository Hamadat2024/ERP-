# ERP+ Release Backlog, Risk Register, Country Packs & Business Decisions

**Stage:** Stage 0 — Discovery  
**Version:** 1.0  
**Date:** 2026-12-15

---

## 1. Staged Delivery Backlog & Gates

| Stage | Release | Scope | Exit Gate |
| :--- | :--- | :--- | :--- |
| **Stage 0** | Pre-build | Scope inventory, ADR-001, module dependency graph, data model, role & field policy matrix, backlog, risk register, credentials/decisions list. | Every BRD requirement maps to a release and acceptance case. |
| **Stage 1** | Release A (Foundation) | Tenant onboarding, OIDC-compatible auth, entities/branches/depts, provider & tenant roles, support grants, audit log, central policy service, versioned catalogue, entitlement checks, atomic quota/seat reservations, bilingual EN/AR RTL web shell, PostgreSQL RLS migrations & deterministic seeds. | Cross-tenant isolation (`AT04`), denied field masking, unpurchased entitlement denial (`AT01`), dependency conflict (`AT02`), concurrent seat reservation (`AT07`), and 60s revocation tests pass. |
| **Stage 2** | Release A (Commerce) | Provider invoices, receipts, credits, dual-approval refunds, subscription state machine (`trial`→`active`→`past_due`→`grace`→`suspended`→`canceled`/`expired`), verified webhook inbox, transactional outbox, dunning, reconciliation, sandbox payment adapter + manual bank transfer. | Duplicate/delayed/out-of-order webhook replay (`AT03`, `AT09`) and grace expiry mid-queue (`AT08`) pass. |
| **Stage 3** | Release A (Core ERP) | M01 Finance (posting service, COA, journals, reversals, period locks, statements), M02 CRM/Sales, M03 Procurement, M04 Inventory (weighted average, atomic reservation/pick), Quote-to-Cash (`FLOW 001`), Procure-to-Pay (`FLOW 002`), Stock (`FLOW 003`). | Balanced journals, locked periods, duplicate source block (`AT05`), stock contention, partial delivery/returns, 3-way match tolerance (`AT06`), Arabic RTL journey (`AT10`) pass. |
| **Stage 4** | Release B (Operations) | M05 HR, M07 Projects, M10 Maintenance, M12 Customer/Supplier/ESS Portals, M13 Documents/Approvals, SUP 001 Support Tickets, M14 BI reporting. | Employee privacy/salary masking, time approval & no-duplicate billing, maintenance work orders, customer claim & supplier portal scope (`AT04`) pass. |
| **Stage 5** | Release C (Specialist) | M06 Payroll (requires validated country pack), M08 Retail/POS (separate offline conflict spec), M09 Manufacturing, M11 Quality Management. | Payroll golden cases, BOM/WIP production cost & traceability, POS returns, quality release holds pass. |
| **Stage 6** | Release D (Enterprise) | M15 Group Consolidation (currency translation, intercompany matching, eliminations), Enterprise SSO, advanced audit, optional dedicated DB deployment. | Translated consolidation with eliminations, cross-entity controls, recovery evidence pass. |
| **Stage 7** | Go-Live Readiness | Data migration dry-run & reconciliation (`MIG 001`, `AT11`), security assessment, load profile (500 tenants / 100 rps), isolated restore drill (`AT12`), operational runbooks, user guides, role-based UAT. | Zero unresolved critical/high defects, signed financial reconciliation, verified RPO/RTO, accurate module readiness flags. |

---

## 2. Risk Register

| ID | Risk | Severity | Mitigation |
| :--- | :--- | :--- | :--- |
| **R-01** | Cross-tenant data leakage via missing `WHERE tenant_id` or object URLs | Critical | Enforce PostgreSQL `FORCE ROW LEVEL SECURITY` with non-owner `erp_runtime` role (`NOBYPASSRLS`), composite `(tenant_id, id)` FKs, tenant-scoped object keys, and automated adversarial tests (`AT04`). |
| **R-02** | Stale permissions or suspended tenant writes executing in queued jobs | High | Short-lived cache keyed by `(tenant_id, entitlement_revision)` invalidated immediately on change; ≤60s TTL; workers re-run policy check at execution and commit (`AT08`). |
| **R-03** | Concurrent user invitations exceeding seat quota | High | Atomic conditional update / row-level lock on `control.quota_buckets` inside the same DB transaction as `seat_reservations` insert (`AT07`). |
| **R-04** | Duplicate or out-of-order payment webhooks corrupting balances/access | High | Verify raw signature, store in `inbox_events` keyed by `(provider, event_id)`, ignore duplicates, fetch authoritative state for out-of-order events, atomic receipt+entitlement commit (`AT03`, `AT09`). |
| **R-05** | Floating-point rounding errors or unbalanced ledger postings | Critical | `NUMERIC` columns + decimal arithmetic library only; centralized `PostingService` validating `SUM(debit) == SUM(credit)` atomically with unique source key (`AT05`). |
| **R-06** | Unverified statutory/payroll compliance claims | High | Country packs require advisor sign-off and passing golden datasets before commercial activation; no global statutory compliance claim. |
| **R-07** | Scope creep / selling unfinished modules | Medium | Separate engineering readiness from commercial availability in `control.modules`; unfinished modules blocked at API and hidden from production sales catalogue. |

---

## 3. Country Packs Register (Status: Unvalidated)

| Country Pack Key | Jurisdiction | Scope | Status | Blocking Prerequisites |
| :--- | :--- | :--- | :--- | :--- |
| `pack_default_intl` | Generic / International (Sandbox) | Non-statutory COA template, configurable VAT placeholder, ISO currency formatting | **Sandbox Only** | Not for statutory filing |
| `pack_sa` (Proposed) | Saudi Arabia (KSA) | ZATCA e-invoicing, GOSI payroll, VAT | **Not Started / Unvalidated** | Local tax/payroll advisor sign-off + golden test cases |
| `pack_ae` (Proposed) | United Arab Emirates (UAE) | UAE VAT, WPS payroll, corporate tax | **Not Started / Unvalidated** | Local tax/payroll advisor sign-off + golden test cases |
| `pack_eg` (Proposed) | Egypt | ETA e-invoicing, social insurance, income tax | **Not Started / Unvalidated** | Local tax/payroll advisor sign-off + golden test cases |

---

## 4. Open Business Decisions & Missing External Credentials

These items are surfaced for business/operations owners and **do not block local Stage 1–3 implementation**:

| Item | Type | Current Local Default | Owner |
| :--- | :--- | :--- | :--- |
| Launch jurisdictions & statutory scope | Business decision | Configurable `country_code` + sandbox pack | Product Owner & Legal |
| Final tariffs, currency price books & annual discount | Business decision | Starter \$79 / Business \$299 / Enterprise \$999 (configurable defaults) | Commercial Lead |
| Payment processor (Stripe / regional PSP) | External credential | Deterministic local sandbox adapter + manual bank transfer | Finance & Engineering |
| Transactional Email / SMS / WhatsApp providers | External credential | Local console/outbox sandbox logger | Operations |
| S3-compatible object storage credentials | External credential | Local sandbox storage / MinIO in `docker-compose.yml` | Operations |
| Enterprise OIDC/SAML Identity Provider | External credential | Local OIDC-compatible JWT/session issuer | Security Lead |
| Cloud hosting region & dedicated DB pricing | Business decision | Local Docker Compose / IaC templates | Operations & Commercial |
