# ERP+ Stage 2 Subscription Commerce — QA & Security Assessment Report

**Date:** 2026-12-15  
**Scope:** Stage 2 Subscription Commerce (`0004_subscription_commerce.sql`, `payment-adapter.ts`, `billing.service.ts`, `billing.controller.ts`, OpenAPI spec, bilingual UI updates)  
**Test Environment:** Node.js v24.14.0, Windows, Embedded PostgreSQL (`@electric-sql/pglite` with `FORCE ROW LEVEL SECURITY` + `NOBYPASSRLS`)

---

## 1. Executive Summary

- **Automated Verification:** **23 / 23** tests passed across all 4 suites ([stage1-gate.test.ts](file:///C:/Users/abdos/.gemini/antigravity/scratch/erp-plus/apps/api/test/stage1-gate.test.ts), [stage1-qa-security.test.ts](file:///C:/Users/abdos/.gemini/antigravity/scratch/erp-plus/apps/api/test/stage1-qa-security.test.ts), [stage2-commerce-gate.test.ts](file:///C:/Users/abdos/.gemini/antigravity/scratch/erp-plus/apps/api/test/stage2-commerce-gate.test.ts), and [stage2-qa-security.test.ts](file:///C:/Users/abdos/.gemini/antigravity/scratch/erp-plus/apps/api/test/stage2-qa-security.test.ts)).
- **Build & Type Safety:** `npm run build` and `npm run typecheck` passed with **0 errors** across all 3 workspaces.
- **Defects Identified & Remediated:** 5 Stage 2 financial, cryptographic, and QA defects were found during code audit and fixed immediately.

---

## 2. Stage 2 Findings Discovered & Remediated

| ID | Severity | Finding | Remediation Applied | Verification |
| :--- | :--- | :--- | :--- | :--- |
| **S2-F01** | **High** | Invalid `occurredAt` timestamps in webhooks produced `NaN`, bypassing `eventTimeMs < lastMs` out-of-order stale-event protection. | Added explicit `!Number.isNaN(parsedEventTimeMs)` check returning `400 VALIDATION_ERROR` before inbox processing. | `S2-SEC-01` verified `"not-a-date"` returns `400`. |
| **S2-F02** | **High** | Receipt allocation on webhooks and manual bank transfers did not enforce receipt-to-invoice currency equality, risking mixed-currency ledger corruption (`TECH FIN 001`). | Added strict `receipt.currency === inv.currency` guard on both webhook payments and manual bank transfer approvals. | `S2-SEC-01` & `S2-QA-01` verified `EUR` payments on `USD` invoices are rejected with `400`. |
| **S2-F03** | **Medium** | Non-UUID `invoiceId`/`contractId` or negative/zero `amount` in signed webhooks propagated PostgreSQL constraint/syntax errors as HTTP 500. | Added explicit UUID validation and `amtMicros > 0n` check returning `400 VALIDATION_ERROR`. | `S2-SEC-01` verified bad UUIDs and negative amounts return `400`. |
| **S2-F04** | **Medium** | Approving a manual bank transfer against an already-paid invoice (`balance_due = 0`) attempted a `0`-amount allocation violating `CHECK (amount > 0)`. | Added `balMicros <= 0n` guard returning `409 REVISION_CONFLICT`. | `S2-QA-01` verified 3rd receipt on paid invoice returns `409 REVISION_CONFLICT`. |
| **S2-F05** | **Medium (QA)** | `PAY 003` requires credit notes distinct from cash refunds; `control.credits` schema existed without API endpoints. | Added `POST /v1/control/credits` (`billing_operator`) and `POST /v1/control/credits/:id/approve` (separate `billing_approver`) with balance cap. | `S2-QA-02` verified dual approval, balance reduction, and over-balance `409` block. |

---

## 3. Stage 2 Verification Matrix

| Test Case | Coverage | Result |
| :--- | :--- | :--- |
| `AT03` Webhook Replay & Out-of-Order | 3× paid webhook → 1 receipt, 1 allocation; stale cancellation after paid recovery returns `ignored_stale` and preserves `active` access | **PASS** |
| `AT09` Partial Refund & Callback Replay | Partial refund with separation of duties, callback replay does not double-count, over-receipt cumulative refund blocked (`409`) | **PASS** |
| `PAY 001` / `SUB 003` Bank Transfer | Evidence required, `pending_approval` does not activate access, separate approval allocates & activates | **PASS** |
| `SUB 004` / `AT08` Dunning Lifecycle | `payment.failed` → `past_due` → `grace` → `suspended`; writes blocked (`TENANT_SUSPENDED`), tenant billing invoice read allowed | **PASS** |
| `SUB 005` Cancel at Period End | Retains paid access until `current_period_end`, then dunning transitions to `canceled` (`TENANT_INACTIVE`) | **PASS** |
| `S2-SEC-01` & `S2-SEC-02` Security | Missing/bad HMAC (`401`), bad provider (`404`), `NaN` date (`400`), currency mismatch (`400`), RBAC & tenant invoice isolation | **PASS** |
| `S2-QA-01` & `S2-QA-02` Financials | Partial receipts, overpayment unapplied remainder, already-paid `409`, credit notes with dual approval, exact BigInt micro-unit decimal math (`0.10 + 0.20 === 0.300000`) | **PASS** |
| Live Compiled HTTP Smoke Test | `node dist/main.js` booted with migration `0004`, served `/v1/control/billing/overview` (`sandbox`), rejected unsigned webhook with `401` | **PASS** |
