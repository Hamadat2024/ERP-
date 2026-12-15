# ERP+ Operational Runbooks (Stage 7 — OPS 001)

**Version:** 1.0  
**Date:** 2026-12-15  
**Targets (Configurable SLA Baseline):** 99.9% Monthly Availability, RPO ≤ 15 min, RTO ≤ 4 hours

---

## 1. Failed Renewal Batches & Dunning Backlog
- **Detection:** Alert on `control.billing_invoices` with `status = 'open'` past `due_date` and `retry_count >= 3`, or dunning worker lag > 15 min.
- **Action:** Inspect `control.subscription_states` and `control.inbox_events` for processor errors; re-run `POST /v1/control/billing/dunning/run` with idempotent `asOf`; never manually flip tenant status to `active` without a verified receipt or approved credit terms (`SUB 003`).

## 2. Webhook Backlog or Duplicate Delivery Storm
- **Detection:** Spike in `control.inbox_events` with `status = 'received'` or HTTP `401` signature failures.
- **Action:** Verify `PAYMENT_WEBHOOK_SECRET` rotation in secret manager; replay missed events from processor dashboard (deduplication via `UNIQUE(provider, provider_event_id)` guarantees zero duplicate receipts); run `POST /v1/control/billing/reconcile` against settlement file.

## 3. Leaked Credentials or Compromised Session
- **Detection:** Suspicious cross-tenant `403` spikes or unauthorised login alert.
- **Action:** Immediately deactivate affected user (`POST /v1/erp/users/:userId/deactivate`) or revoke support grant (`POST /v1/control/support-grants/:id/revoke`) — effective within < 60s (`ENT 004`). Rotate `JWT_SECRET` via secret manager for global revocation.

## 4. Incorrect Entitlements or Emergency Feature Hazard
- **Action:** Insert/update `control.kill_switches` (`is_disabled = TRUE`) for immediate global halt without mutating commercial contracts; then issue corrective revision via `POST /v1/control/subscriptions/:id/changes` (auto-invalidates entitlement cache).

## 5. Stuck Journal Posting or Warehouse Stock Contention
- **Action:** Check `erp.fiscal_periods` for closed period (`PERIOD_CLOSED`); for stock contention (`409 REVISION_CONFLICT`), inspect active `erp.stock_reservations` and release stale reservations rather than disabling negative-stock checks.

## 6. Encrypted Backup & Isolated Restore Drill (`AT12`)
- **Procedure:** Take encrypted PostgreSQL PITR backup + S3 attachment snapshot → restore into an isolated staging/recovery PostgreSQL instance → verify `erp_runtime` `NOBYPASSRLS` and `FORCE ROW LEVEL SECURITY` are intact → run Trial Balance reconciliation across tenants → record observed RPO and RTO (never infer from architecture).

## 7. Suspended / Canceled Tenant Retention Export
- **Action:** Suspended tenants retain access to `POST /v1/exports`, `GET /v1/erp/billing/invoices`, and `GET /v1/erp/finance/statements` under retention policy (`SUB 004`). Purge occurs only after retention expiry and legal-hold verification.
