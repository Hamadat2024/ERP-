# ERP+ Production Deployment Guide

**Version:** 1.1  
**Date:** 2026-12-16

> **Primary Hosting Stack:** **Vercel** (Next.js `apps/web` + NestJS `apps/api` via Vercel Services Beta) + **Neon Postgres** (Vercel Marketplace). See the dedicated [Vercel + Neon Deployment Guide](./vercel-neon-deployment.md) for step-by-step provisioning (`vercel link`, `vercel install neon`, migrations, and CI/CD).

---

## 1. Security & Database Role Separation (`TECH SEC 001`)
1. Run migrations (`0001`–`0010`) using the direct/unpooled migrator connection (`DATABASE_URL_UNPOOLED` on Neon or `DATABASE_MIGRATOR_URL`).
2. Configure the runtime API and workers to execute all queries under the non-owner `erp_runtime` role (`NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`) with `SET LOCAL app.tenant_id` inside every tenant transaction (compatible with Neon PgBouncer transaction pooling).
3. Never set `ENABLE_DEMO_SANDBOX=true` in staging or production.

## 2. Required Production Secrets (Inject via Secret Manager)
- `POSTGRES_MIGRATOR_PASSWORD` / managed PostgreSQL 16 TLS connection string
- `JWT_SECRET` (minimum 32-byte cryptographically random secret, rotated periodically)
- `PAYMENT_WEBHOOK_SECRET` & live PSP credentials (replace `SandboxPaymentAdapter`)
- `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`
- `REDIS_URL` (TLS-enabled managed Redis 7)

## 3. Deployment Steps (Docker Compose / Container Orchestrator)
```bash
# 1. Build and start stack
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d

# 2. Verify health & headers
curl -i http://localhost:4000/health
```

## 4. Expand-and-Contract Migrations & Rollback
- All schema changes use backwards-compatible expand-and-contract SQL migrations tracked in `control.schema_migrations` with SHA-256 checksums.
- Before applying destructive migrations, take an encrypted PostgreSQL snapshot and validate restore in an isolated environment (`AT12`).
