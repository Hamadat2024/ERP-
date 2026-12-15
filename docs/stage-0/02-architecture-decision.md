# ADR-001: Custom Modular Monolith vs. Licensed ERP Foundation

**Status:** Accepted (Baseline for Local Implementation; Commercial Sign-off Pending for Production)  
**Date:** 2026-12-15  
**Stage:** Stage 0 — Discovery  
**Related Requirements:** `TECH SEC 001`, `TECH ENT 001`, `TECH FIN 001`, `TECH PAY 001`, `NFR 001–005`

---

## 1. Context

ERP+ requires a multitenant SaaS ERP platform with:
1. A strict **provider control plane** separated from **tenant ERP workspaces** (separate auth audiences, separate roles, separate financial ledgers, scoped break-glass support grants).
2. **Database-enforced tenant isolation** (PostgreSQL Row Level Security with a non-owner runtime role, `NOBYPASSRLS`, tenant-aware composite foreign keys, and optional dedicated DB per Enterprise tenant).
3. **Versioned commercial entitlements** enforced uniformly across REST handlers, background workers, reports, exports, and integrations (60-second revocation SLA, atomic seat reservation).
4. **Immutable double-entry accounting** with decimal arithmetic, period locks, unique source posting references, and atomic inventory/finance transactions.
5. **First-class bilingual English (LTR) and Modern Standard Arabic (RTL)** UX with WCAG 2.2 AA accessibility.

Before writing core domain code, the implementation prompt requires an explicit architecture decision comparing a custom implementation against adopting a licensed ERP foundation.

---

## 2. Options Evaluated

| Criterion | Option A: Custom Modular Monolith (TypeScript / Next.js / NestJS / PostgreSQL / Redis / S3) | Option B: Odoo (Community LGPL-3 / Enterprise Proprietary) | Option C: ERPNext / Frappe (GPL-3) |
| :--- | :--- | :--- | :--- |
| **Licence & SaaS Obligations** | 100% proprietary IP owned by ERP+; MIT/Apache dependencies only; no copyleft or per-seat upstream royalty. | Enterprise requires per-user/per-tenant licensing and forbids reselling as white-label SaaS without special agreement; Community lacks full accounting/enterprise modules. | GPL-3 requires careful legal compliance if distributed; SaaS hosting avoids distribution trigger, but upstream coupling is high. |
| **Multitenant Isolation** | Native shared DB with PostgreSQL RLS (`FORCE ROW LEVEL SECURITY`, non-owner role, tenant FKs) + optional dedicated DB for Enterprise. | Database-per-tenant only; high operational overhead at 500+ tenants; no native provider control plane with RLS. | Site/DB-per-tenant (MariaDB); lacks PostgreSQL RLS and strict provider-vs-tenant auth audience separation. |
| **Control Plane & Entitlements** | First-class versioned catalogue, atomic seat reservation, 60s revocation, and central policy service baked into every handler/worker. | Requires heavy custom external billing/provisioning orchestration; internal module install is schema-mutating per tenant DB. | Requires custom Frappe Press-style SaaS orchestration; entitlement enforcement is coarse-grained. |
| **Accounting & Posting Integrity** | Purpose-built shared `PostingService` with `NUMERIC` arithmetic, immutable journals, unique source keys, and single-DB-transaction finance+stock commits. | Mature accounting in Enterprise (paid), limited in Community; Python ORM abstractions can obscure transactional locks. | Mature accounting, but tightly coupled to Frappe DocType hooks and MariaDB. |
| **Bilingual EN/AR RTL & UX** | Clean Next.js design system built from day 1 for LTR/RTL parity, WCAG 2.2 AA, and custom ERP+ modular plus logo. | Generic back-office UI; RTL and custom SaaS onboarding/provider console require heavy overrides. | Frappe Desk UI is opinionated; hard to deliver bespoke bilingual SaaS experience and external portals. |
| **Upgrade Path & Delivery Cost** | Higher initial engineering investment for M01–M11 domain breadth, but zero upstream breaking-upgrade tax and clean modular release gating (Stages 1–7). | High ongoing upgrade cost across custom modules every annual Odoo release + licensing cost. | Moderate-to-high maintenance cost tracking Frappe major versions. |

---

## 3. Decision

**Adopt Option A: Custom Modular Monolith** on the proposed technical baseline:
- **Language & Runtime:** TypeScript 5.x on Node.js 24 LTS (pinned in `.nvmrc` / `package.json` `engines`).
- **Monorepo Structure:** npm workspaces (`apps/api`, `apps/web`, `packages/shared`) with committed `package-lock.json`.
- **Backend API & Workers:** NestJS (modular domain modules with explicit interfaces, strict DTO validation, OpenAPI generation, and worker entrypoints).
- **Frontend:** Next.js (App Router) + React + TypeScript with bilingual EN (LTR) / AR (RTL) design system, WCAG 2.2 AA semantics, and the modular plus ERP+ logo with `prefers-reduced-motion` support.
- **Database:** PostgreSQL 16+ with `NUMERIC` decimal columns, tenant-aware composite FKs, `ENABLE/FORCE ROW LEVEL SECURITY`, separate migration (`erp_migrator`) and non-owner runtime (`erp_runtime`, `NOBYPASSRLS`) roles.
  - **Local Zero-Dependency Execution Mode:** Because Docker and local PostgreSQL are not installed on the current development host, the database layer supports both standard `pg` (for Docker/staging/production PostgreSQL 16+) and embedded real PostgreSQL via `@electric-sql/pglite` for local dev and automated adversarial tests, running the exact same PostgreSQL DDL, RLS policies, roles, `SET LOCAL` transaction context, and `NUMERIC` constraints.
- **Cache & Queues:** Redis 7+ (with an in-memory deterministic fallback adapter for local dev/test when `REDIS_URL` is unset, preserving TTL and explicit cache invalidation semantics).
- **Object Storage:** S3-compatible storage (MinIO in `docker-compose.yml`, local filesystem sandbox adapter when S3 credentials are absent).

---

## 4. Consequences & Safeguards

1. **No Copied Licensed Source:** Zero code copied from Odoo, ERPNext, or any copyleft ERP.
2. **Staged Delivery & Readiness Gating:** Modules are built and verified in controlled stages (Stage 1 Foundation → Stage 2 Billing → Stage 3 Core ERP → Stage 4 Operations → Stage 5 Specialist → Stage 6 Enterprise → Stage 7 Release Readiness). Unfinished modules are flagged `NOT_READY` and blocked from commercial sale.
3. **Explicit Re-evaluation Gate:** If leadership later elects to license an external foundation for specialist modules (e.g., M09 Manufacturing or M06 Country Payroll), the modular interface boundary allows replacing a single module behind an adapter without compromising the control plane, RLS isolation, or general ledger posting contract.
