# ERP+ — Multitenant Modular ERP SaaS Platform

ERP+ is a production-oriented multitenant ERP SaaS platform with a separated **Provider Control Plane** and isolated **Tenant ERP Workspaces**, built with bilingual English (LTR) and Modern Standard Arabic (RTL) support.

> **Current Delivery Stage:** Stage 0 (Discovery) & Stage 1 (Foundation)  
> **Commercial & Statutory Notice:** Proposed tariffs, seat/storage quotas, 14-day trial, 7-day grace, country scope, and SLA targets are **configurable defaults requiring business validation**. Unfinished modules (`M01`–`M15`) remain marked `unavailable` in the commercial catalogue until their respective stages pass verification gates.

---

## Repository Structure

```text
erp-plus/
├── docs/stage-0/
│   ├── 01-requirements-inventory.md       # Full BRD traceability matrix (PKG, SUB, PAY, ENT, FIN, FLOW, POR, SUP, MIG, OPS, NFR -> Releases & AT01-AT12)
│   ├── 02-architecture-decision.md        # ADR-001: Custom Modular Monolith vs Licensed ERP Foundation
│   ├── 03-module-dependency-graph.md      # M01-M16 dependency graph & readiness vs commercial availability register
│   ├── 04-data-model.md                   # 11-domain data model, PostgreSQL RLS & tenant-aware composite FKs
│   ├── 05-role-and-field-policy-matrix.md # 7 provider roles, 14 tenant roles, sensitive field masking & support grants
│   └── 06-backlog-risks-and-decisions.md  # Stage 0-7 backlog, risk register, unvalidated country packs & open decisions
├── packages/shared/                       # Shared types, error codes, module defaults
├── apps/api/                              # NestJS Modular Monolith API + PostgreSQL RLS migrations & seeds + Stage 1 gate tests
├── apps/web/                              # Next.js 15 Bilingual EN (LTR) / AR (RTL) Shell (Provider Console & Tenant Workspace)
├── docker-compose.yml                     # PostgreSQL 16 + Redis 7 + MinIO S3 for containerised local infrastructure
└── .env.example                           # Environment placeholders (no secrets)
```

---

## Prerequisites & Local Setup

- **Node.js:** `>= 22.0.0` (tested on Node 24 LTS)
- **Database:**
  - **Zero-Dependency Local Mode (Default):** Uses embedded PostgreSQL via `@electric-sql/pglite` (`DATABASE_URL=pglite://.data/erp-plus`), executing the exact same PostgreSQL SQL migrations, `FORCE ROW LEVEL SECURITY`, non-owner `erp_runtime` role (`NOBYPASSRLS`), composite FKs, and `NUMERIC` arithmetic.
  - **PostgreSQL 16 + Redis + MinIO Mode:** Run `docker compose up -d` and set `DATABASE_URL` in `.env` to your PostgreSQL connection string.

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Build shared package, API, and Web app
npm run build

# 3. Run database migrations & deterministic seeds (2 tenants: Alpha Trading + Beta Enterprise)
npm run migrate
npm run seed

# 4. Run Stage 1 adversarial & gate verification tests
npm test

# 5. Start API (port 4000) and Bilingual Web Shell (port 3000)
npm run dev:api
npm run dev:web
```

---

## Deterministic Sandbox Accounts (`ENABLE_DEMO_SANDBOX=true`)

All seeded sandbox accounts use password `DemoPass123!` (local sandbox only; never enable in production):

| Audience | Email | Tenant | Role | Purpose |
| :--- | :--- | :--- | :--- | :--- |
| `provider` | `superadmin@erpplus.local` | — | `provider_super_admin` | Provider overview, catalogue, support grants |
| `provider` | `submgr@erpplus.local` | — | `subscription_manager` | Plan changes, dependency conflict preview |
| `provider` | `support@erpplus.local` | — | `support_agent` | Scoped, expiring, read-only support grants |
| `tenant` | `owner@alpha.local` | `alpha-trading` (Starter) | `tenant_owner` | 4/5 seats used (1 seat left for AT07) |
| `tenant` | `hr@alpha.local` | `alpha-trading` (Starter) | `hr_officer` | Salary removed, IBAN & National ID masked |
| `tenant` | `payroll@alpha.local` | `alpha-trading` (Starter) | `payroll_officer` | Denied M06 Payroll API (`FEATURE_NOT_ENTITLED`, AT01) |
| `tenant` | `owner@beta.local` | `beta-enterprise` (Enterprise) | `tenant_owner` | Multi-entity (UAE + KSA), M04+M09 active (AT02) |
| `tenant` | `payroll@beta.local` | `beta-enterprise` (Enterprise) | `payroll_officer` | Full salary/IBAN/National ID + M06 entitled |
