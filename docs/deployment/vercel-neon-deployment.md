# ERP+ Deployment Guide — Vercel + Neon Postgres

**Target Architecture:** Vercel (Next.js `apps/web` + NestJS `apps/api` via **Vercel Services (Beta)**) + **Neon Postgres** (Vercel Marketplace)  
**Date:** 2026-12-16

> **Note:** [Vercel Services](https://vercel.com/docs/services) is currently in **Beta** on all Vercel plans. It deploys both `apps/web` (frontend) and `apps/api` (backend) together in one atomic Vercel deployment with unified routing (`/v1/*` and `/health` → `backend`, `/*` → `frontend`).

---

## 1. Architecture Summary

| Layer | Component | Configuration |
|---|---|---|
| **Frontend** | Next.js 15 (`apps/web`) | Same-origin API calls (`/v1/*`) on Vercel; falls back to `http://localhost:4000` locally |
| **Backend API** | NestJS 11 (`apps/api`) | Serverless / Fluid Compute entrypoint `apps/api/src/vercel.ts` (`dist/vercel.js`) with `rawBody: true` + `applySecurityHardening(app)` |
| **Routing** | Root `vercel.json` | `/v1/(.*)` & `/health` → `backend` service; `/(.*)` → `frontend` service |
| **Database** | Neon Postgres (PostgreSQL 16+) | Pooled `DATABASE_URL` (PgBouncer) for runtime queries + direct `DATABASE_URL_UNPOOLED` for SQL migrations (`0001`–`0010`) |
| **Tenant Isolation** | PostgreSQL `FORCE ROW LEVEL SECURITY` | `DatabaseService` runs `BEGIN` → `SET LOCAL ROLE erp_runtime` (`NOBYPASSRLS`) → `set_config('app.tenant_id', $1, true)` → `COMMIT`, fully compatible with Neon PgBouncer transaction pooling |

---

## 2. Step-by-Step Provisioning (Vercel CLI + Neon Marketplace)

### Step 1 — Install and authenticate Vercel CLI
```bash
npm install --global vercel@50
vercel login
```

### Step 2 — Link the repository to a Vercel project
Run from the repository root (`erp-plus`):
```bash
vercel link
```

### Step 3 — Provision Neon Postgres via Vercel Marketplace
```bash
vercel install neon
```
This provisions a Neon Postgres database, connects it to your Vercel project, and automatically configures:
- `DATABASE_URL` / `POSTGRES_URL` (pooled via PgBouncer — used by `apps/api` runtime)
- `DATABASE_URL_UNPOOLED` / `POSTGRES_URL_NON_POOLING` (direct — used by `npm run migrate`)

### Step 4 — Set required production secrets on Vercel
```bash
# Generate a 32+ byte random secret for JWT_SECRET and PAYMENT_WEBHOOK_SECRET
vercel env add JWT_SECRET production
vercel env add PAYMENT_WEBHOOK_SECRET production
vercel env add ENABLE_DEMO_SANDBOX production   # set to: false
vercel env add AUTO_MIGRATE_ON_BOOT production  # set to: false
```
*(Optional for Preview deployments: set `JWT_SECRET`, `PAYMENT_WEBHOOK_SECRET`, and `ENABLE_DEMO_SANDBOX=false` in `preview` as well.)*

### Step 5 — Pull environment variables locally and run SQL migrations against Neon
```bash
vercel env pull .env.local --yes

# Run migrations (0001 through 0010) against Neon's direct unpooled connection:
npx dotenv-cli -e .env.local -- npm run migrate
```
Migration `0010_neon_pg16_role_grant.sql` automatically grants `erp_runtime` to the Neon connection role (e.g., `neondb_owner`) so `SET LOCAL ROLE erp_runtime` succeeds under PostgreSQL 16+ rules.

### Step 6 — Deploy Preview and Production
```bash
# Preview deployment
vercel

# Verify health endpoint on preview URL
curl -i https://<your-preview-url>/health

# Promote / deploy to production
vercel --prod
```

---

## 3. Optional GitHub Actions Continuous Deployment
`.github/workflows/ci.yml` includes a `deploy-vercel` job that deploys prebuilt bundles (`vercel build --prod` + `vercel deploy --prebuilt --prod`) after all builds, typechecks, and 53 tests pass.

To activate it in GitHub (`Settings → Secrets and variables → Actions`):
1. Add Secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` (values from `.vercel/project.json` after `vercel link`).
2. Add Variable: `VERCEL_DEPLOY_ENABLED` = `true`.

---

## 4. Security & Operational Checklist for Neon + Vercel
- [ ] `ENABLE_DEMO_SANDBOX=false` in production.
- [ ] `AUTO_MIGRATE_ON_BOOT=false` in production (run `npm run migrate` as an explicit release step against `DATABASE_URL_UNPOOLED`).
- [ ] TLS enforced (`sslmode=require` on Neon; `DatabaseService` automatically enables `rejectUnauthorized: true` for `.neon.tech` hosts).
- [ ] `PG_POOL_MAX=5` (default when `VERCEL=1`) to stay well within Neon PgBouncer limits.
- [ ] Replace `SandboxPaymentAdapter` with a live PSP adapter before accepting real billing traffic.
- [ ] Enable Neon Point-in-Time Recovery (PITR) and verify restore drills (`AT12`).
