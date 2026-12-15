# ERP+ Stage 3 Core ERP (M01–M04) — QA & Security Assessment Report

**Date:** 2026-12-15  
**Scope:** Stage 3 Core ERP (`0005_core_erp_m01_m04.sql`, `0006_stage3_hardening.sql`, `posting.service.ts`, `inventory.service.ts`, `erp-core.service.ts`, `erp-core.controller.ts`)  
**Test Environment:** Node.js v24.14.0, Windows, Embedded PostgreSQL (`@electric-sql/pglite` with `FORCE ROW LEVEL SECURITY` + `NOBYPASSRLS`)

---

## 1. Executive Summary

- **Automated Verification:** **31 / 31** tests passed across all 6 suites (`stage1-gate`, `stage1-qa-security`, `stage2-commerce-gate`, `stage2-qa-security`, `stage3-core-erp-gate`, `stage3-qa-security`).
- **Build & Type Safety:** `npm run build` and `npm run typecheck` passed with **0 errors** across all 3 workspaces.
- **Defects Identified & Remediated:** 5 Stage 3 accounting immutability, input-validation, and workflow defects were found during audit and fixed immediately.

---

## 2. Stage 3 Findings Discovered & Remediated

| ID | Severity | Finding | Remediation Applied | Verification |
| :--- | :--- | :--- | :--- | :--- |
| **S3-F01** | **High** | `erp.journal_lines` lacked a DB-level immutability trigger for lines belonging to posted journals (`FIN 002`). | Added `trg_immutable_posted_journal_lines` in [0006_stage3_hardening.sql](file:///C:/Users/abdos/.gemini/antigravity/scratch/erp-plus/apps/api/src/db/migrations/0006_stage3_hardening.sql) blocking `UPDATE` and `DELETE` on posted journal lines. | `S3-SEC-01` verified both `UPDATE` and `DELETE` are rejected by PostgreSQL. |
| **S3-F02** | **High** | `erp.stock_moves` lacked a DB-level append-only immutability trigger (`TECH FIN 001`). | Added `trg_immutable_stock_moves` in `0006_stage3_hardening.sql` blocking any `UPDATE` or `DELETE` on stock movement history. | `S3-SEC-01` verified both `UPDATE` and `DELETE` are rejected by PostgreSQL. |
| **S3-F03** | **Medium** | Missing UUID, date-format (`YYYY-MM-DD`), empty-line, and missing-line checks across M01–M03 handlers could propagate DB `22P02`/`22007` or `TypeError` as HTTP 500. | Added explicit UUID, date-format, positive-qty, and `404 NOT_FOUND` line checks in `posting.service.ts` and `erp-core.service.ts`. | `S3-QA-02` verified bad dates and non-UUID PO IDs return clean `400 VALIDATION_ERROR`. |
| **S3-F04** | **Medium (QA)** | `FLOW 002` / `AT06` requires explicit authorised resolution to release a 3-way match bill exception hold. | Added `POST /v1/erp/supplier-bills/:id/resolve-exception` (requiring `finance.approve` + mandatory reason) releasing the hold and posting `GRNI/AP` atomically. | `S3-QA-02` verified resolution posts `GRNI/AP`, transitions to `exception_resolved`/`ready_for_payment`, and blocks duplicate resolution (`409`). |

---

## 3. Stage 3 Verification Matrix

| Test Case | Coverage | Result |
| :--- | :--- | :--- |
| `AT05` M01 Finance | Unbalanced journal blocked (`400`), duplicate source blocked (`409`), immutable posted journal & lines, period close (`PERIOD_CLOSED`), authorised reopen, linked reversal | **PASS** |
| `AT06` & `FLOW 002` Procurement | Partial goods receipt (open qty retained), weighted average cost, price/qty variance holds (`match_exception`), matched bill & exception resolution posting `GRNI/AP` | **PASS** |
| `FLOW 003` Inventory | Multi-batch weighted average (`10@100 + 10@200 = 150.000000`), GL `1200` reconciliation (`3000.000000`), concurrent stock reservation contention (`201` + `409`), append-only `stock_moves` | **PASS** |
| `FLOW 001` Sales Quote-to-Cash | Partial delivery with atomic COGS + AR/Revenue journals, customer return validated against delivered qty, reconciled Trial Balance & Balance Sheet (`balanced: true`, `reconciled: true`) | **PASS** |
| `S3-SEC-02` & `S3-SEC-03` Security | Cross-tenant RLS isolation on periods/statements, Sales/HR RBAC denial on Finance/Inventory, suspended tenant blocks all Core ERP writes (`TENANT_SUSPENDED`) while allowing statement reads | **PASS** |
| Live Compiled Smoke Test | `node dist/main.js` applied migrations `0001`–`0006`, booted cleanly, and served balanced `/v1/erp/finance/statements` | **PASS** |
