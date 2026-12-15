# ERP+ Stage 1 Foundation — QA & Security Assessment Report

**Date:** 2026-12-15  
**Scope:** Stage 0 Discovery & Stage 1 Foundation (`packages/shared`, `apps/api`, `apps/web`, PostgreSQL RLS migrations & seeds)  
**Test Environment:** Node.js v24.14.0, Windows, Embedded PostgreSQL (`@electric-sql/pglite` running `FORCE ROW LEVEL SECURITY` + `NOBYPASSRLS`)

---

## 1. Executive Summary

- **Automated Verification:** **14 / 14** tests passed across [stage1-gate.test.ts](file:///C:/Users/abdos/.gemini/antigravity/scratch/erp-plus/apps/api/test/stage1-gate.test.ts) (7) and [stage1-qa-security.test.ts](file:///C:/Users/abdos/.gemini/antigravity/scratch/erp-plus/apps/api/test/stage1-qa-security.test.ts) (7).
- **Build & Type Safety:** `npm run build` and `npm run typecheck` passed with **0 errors** across `packages/shared`, `apps/api`, and `apps/web`.
- **Security & QA Findings Remediated:** 8 code-level, build-level, and dependency-level security/QA defects were identified during the audit and **remediated immediately** before sign-off.
- **Residual Risk:** 2 transitive build-time `postcss` advisories remain inside `next@15.5.29` (upgrading to Next 16.5.1 is a breaking change tracked for Stage 2/7). Zero critical vulnerabilities remain in production dependencies.

---

## 2. Findings Discovered & Remediated

| ID | Severity | Finding | Remediation Applied | Verification |
| :--- | :--- | :--- | :--- | :--- |
| **F-01** | **Critical** | `next@15.2.4`, `@nestjs/*@11.0.12`, `path-to-regexp`, `qs`, `sharp` had 9 known CVEs (1 critical, 5 high, 3 moderate). | Upgraded `@nestjs/common`, `@nestjs/core`, `@nestjs/platform-express` to `11.2.13` and `next` to `15.5.29`. | Re-ran `npm audit --omit=dev`: **0 critical** vulnerabilities; all NestJS, `qs`, `path-to-regexp`, `sharp`, and Next.js RCE/SSRF advisories resolved. |
| **F-02** | **High** | `hashPassword()` in `seed.ts` used a static hardcoded salt (`erp-plus-sandbox-salt-v1`). | Replaced with per-password 16-byte cryptographically random salt (`crypto.randomBytes(16)`) and hex-format validation before `timingSafeEqual`. | `SEC-01` verified distinct hashes for identical passwords and safe rejection of malformed hashes. |
| **F-03** | **High** | `AuthService.verifyTokenSignature()` did not verify `header.alg === 'HS256'` and could throw unhandled `SyntaxError` (HTTP 500) on malformed base64/JSON tokens. | Added strict `alg === 'HS256'` & `typ === 'JWT'` validation, `try/catch` parsing, and claim shape checks returning `401 UNAUTHENTICATED`. | `SEC-02` verified `alg: none`, tampered payloads, garbage tokens, and logged-out tokens all return `401`. |
| **F-04** | **Medium** | Non-UUID route params (`:id`, `:userId`) propagated PostgreSQL `22P02` syntax errors as HTTP 500. | Added explicit UUID validation in `TenantService` & `ControlService` + global `SafeHttpExceptionFilter` preventing raw SQL/stack leakage. | `SEC-05` verified invalid UUIDs return `404` (employees) and `400 VALIDATION_ERROR` (contracts) with zero internal detail leakage. |
| **F-05** | **Medium** | Missing defensive HTTP security headers and Express `x-powered-by` header exposed. | Added `applySecurityHardening()` disabling `x-powered-by` and setting `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Cache-Control: no-store`. | `SEC-05` and live HTTP smoke test verified headers on live responses. |
| **F-06** | **Medium** | `tenant_owner` could deactivate their own active membership, risking accidental tenant lockout. | Blocked self-deactivation in `TenantService.deactivateUser()` with `400 VALIDATION_ERROR`. | `SEC-05` verified self-deactivation is rejected. |
| **F-07** | **Critical (QA)** | Compiled `node dist/main.js` failed at NestJS DI startup because `DatabaseService` had a primitive `string` constructor parameter emitted via `design:paramtypes`. | Refactored `DatabaseService` to a zero-arg constructor reading `process.env.DATABASE_URL`. | Live compiled `node dist/main.js` smoke test booted cleanly (`AppModule dependencies initialized`). |
| **F-08** | **High (QA)** | `tsc` build did not copy `.sql` migrations into `dist/db/migrations`, causing `ENOENT` on compiled startup. | Updated `apps/api` build script to copy `src/db/migrations` into `dist/db/migrations` and added source-path fallback in `migrator.ts`. | Live compiled `node dist/main.js` smoke test applied migrations, seeded 2 tenants, and served `/v1/control/overview` (`MRR_USD: 1078.00`). |

---

## 3. Security & QA Test Matrix Executed

| Suite / Case | Coverage | Result |
| :--- | :--- | :--- |
| `AT04` Cross-Tenant & RLS | Tenant A cannot list/read Tenant B, cannot spoof `x-tenant-id`, raw SQL under `erp_runtime` returns 0 rows | **PASS** |
| `SEC-04` DB-Layer Enforcement | PostgreSQL RLS blocks cross-tenant `INSERT`, composite FK blocks cross-tenant `legal_entity_id`, trigger blocks `UPDATE` on published `plan_versions` | **PASS** |
| `SEC-01` & `SEC-02` Auth/JWT | Random per-user salt, `alg: none` rejection, tampered payload rejection, malformed token `401`, immediate logout revocation | **PASS** |
| `SEC-03` Audience & RBAC | Tenant token rejected on `/v1/control/*`, provider token rejected on `/v1/erp/*`, `support_agent` cannot self-grant, `provider_auditor` read-only | **PASS** |
| Field Masking (`BRD Sec 4`) | Server strips `baseSalary` & `medicalNotes` and masks `bankIban` & `nationalId` on list & export for `hr_officer`; full values for `payroll_officer` | **PASS** |
| `AT01` Entitlement Gate | Starter tenant denied `M06` Payroll API (`FEATURE_NOT_ENTITLED`) even with `payroll_officer` role; Enterprise allowed | **PASS** |
| `AT02` Dependency Conflict | Disabling `M04` Inventory while `M09` Manufacturing is active blocked with `409 MODULE_DEPENDENCY_CONFLICT` | **PASS** |
| `AT07` Concurrent Seats | Two concurrent invites against 1 remaining seat → 1 `201`, 1 `409 QUOTA_EXCEEDED`, consistent `used=4, reserved=1, limit=5` | **PASS** |
| `ENT 004` Revocation & Support | User deactivation revokes JWT immediately; read-only support grant blocks writes and revokes immediately | **PASS** |
| `AT08` Suspended Mode | Suspended tenant writes blocked (`TENANT_SUSPENDED`); allowed read & export remain scoped | **PASS** |
| `QA-01` Idempotency & Controls | Duplicate onboarding & invite keys idempotent; stale revision → `409 REVISION_CONFLICT`; downgrade capacity conflict detected (`BRD PKG 002`); kill switch blocks feature (`KILL_SWITCH_ACTIVE`) | **PASS** |
| `QA-02` Bilingual Parity (`NFR 005`) | 100% EN/AR dictionary key parity and non-empty Arabic strings | **PASS** |
| Live HTTP Smoke Test | Compiled `dist/main.js` started, probed `/health`, `/v1/auth/login`, `/v1/control/overview`, security headers verified, cleanly stopped | **PASS** |
