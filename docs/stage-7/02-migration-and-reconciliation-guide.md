# ERP+ Data Migration & Reconciliation Guide (`MIG 001` / `AT11`)

**Version:** 1.0  
**Date:** 2026-12-15

## 1. Migration Sequence
1. Provision tenant, legal entities, Chart of Accounts, open fiscal period, warehouses, items, and parties.
2. Prepare opening balance CSV/JSON mapped to entity `accountCode` values.
3. Run **Dry Run** (`POST /v1/erp/migrations/opening-balances/dry-run`):
   - Validates unique `batchKey` idempotency, detects duplicate `accountCode` rows, verifies every account exists, and enforces exact `totalDebit === totalCredit`.
   - Any validation error sets batch status to `dry_run_failed` and blocks commit.
4. Finance Lead reviews dry-run totals against legacy signed Trial Balance.
5. Run **Commit** (`POST /v1/erp/migrations/opening-balances/:batchId/commit`):
   - Atomically posts the opening balance journal via `PostingService` (`source_type = 'opening_balance_migration'`, unique per `batchId`).
   - Returns `reconciledTotals` proving `sourceDebit === postedDebit` and `sourceCredit === postedCredit`.
6. Verify `GET /v1/erp/finance/statements` shows `trialBalance.balanced === true` and `balanceSheet.reconciled === true` before opening live transactions.
