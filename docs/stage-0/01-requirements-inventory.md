# ERP+ Requirements Inventory & Traceability Matrix

**Stage:** Stage 0 — Discovery  
**Version:** 1.0  
**Date:** 2026-12-15  
**Source Documents:** `01_ERP_Plus_Business_Model.docx`, `02_ERP_Plus_BRD.docx`, `03_ERP_Plus_Technical_Requirements.docx`, `04_ERP_Plus_Antigravity_Implementation_Prompt.docx`

> **Stage 0 Gate:** Every BRD requirement below maps to a delivery stage, a commercial release (A–D), technical specification ID(s), and one or more acceptance test cases (`AT01`–`AT12` plus stage-specific verification gates).
>
> **Commercial & Statutory Notice:** Proposed tariffs (USD 79 / 299 / 999+), seat/storage quotas, 14-day trial, 7-day grace, country scope, and SLA targets (99.9%, RPO 15m, RTO 4h) are **configurable defaults requiring business validation**. No statutory compliance is claimed for any jurisdiction without an advisor-approved, golden-tested country pack.

---

## 1. Package & Catalogue Requirements

| Req ID | Summary | Technical Ref | Release | Stage | Acceptance Case(s) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **BRD PKG 001** | Draft/publish immutable catalogue versions with currency prices, billing periods, seat classes, capacities, features, dependencies, trial policies, and effective dates. Existing contracts keep agreed price until explicit effective change. | Control catalogue schema, `POST /v1/control/tenants` | Release A | Stage 1 | AT01, AT02 |
| **BRD PKG 002** | Package change preview shows added/removed features, dependency conflicts, new quotas, financial effect, and effective date. Capacity reductions below current use are blocked or scheduled with remediation. No automatic deletion of users/records. | `POST /v1/control/subscriptions/{id}/preview`, `POST /v1/control/subscriptions/{id}/changes` | Release A | Stage 1 (preview/rules), Stage 2 (proration/billing) | AT02, AT07 |

---

## 2. Subscription & Payment Requirements

| Req ID | Summary | Technical Ref | Release | Stage | Acceptance Case(s) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SUB 001** | Create tenant and 14-day default trial, verify owner, accept terms version, select country & billing currency, provision idempotently, send activation status. | `TECH PAY 001`, `POST /v1/control/tenants` | Release A | Stage 1 (provisioning), Stage 2 (lifecycle) | AT01, AT03 |
| **SUB 002** | Support states: `trial`, `pending_payment`, `active`, `past_due`, `grace`, `suspended`, `canceled`, `expired`. Store reason, actor, previous state, effective timestamp. | `TECH PAY 001`, `subscription_states` | Release A | Stage 1 (state model), Stage 2 (transitions) | AT03, AT08 |
| **SUB 003** | Verified receipt or approved credit agreement activates service. Checkout browser redirect alone cannot activate paid access. | `TECH PAY 001`, `POST /v1/webhooks/{provider}` | Release A | Stage 2 | AT01, AT03 |
| **SUB 004** | Failed collection → `past_due` + reminder schedule; 7-day configurable `grace` permits contracted ops; after grace → `suspended` (financial writes stop, authorised read/export retained under retention policy). | `TECH PAY 001`, `TECH ENT 001` | Release A | Stage 2 | AT08 |
| **SUB 005** | Cancellation at period end retains paid access until term ends. Immediate cancellation, security suspension, and reactivation require explicit reason and policy. | `TECH PAY 001` | Release A | Stage 2 | AT08 |
| **PAY 001** | Invoices support line items, taxes, credits, partial receipts, unapplied receipts, balance, due dates. Manual bank transfers require evidence and separate approval. | `TECH PAY 001`, `billing_invoices`, `receipts`, `allocations` | Release A | Stage 2 | AT03, AT09 |
| **PAY 002** | Verify asynchronous processor webhooks (raw body signature), prevent duplicate accounting/activation (inbox deduplication), reconcile provider receipts against settlements. | `TECH PAY 001`, `POST /v1/webhooks/{provider}`, outbox/inbox | Release A | Stage 2 | AT03, AT09 |
| **PAY 003** | Refunds support request, separate approval, submission, success/failure states, partial amounts, cumulative limits. Distinguish credit note vs cash refund vs dispute reversal. | `TECH PAY 001`, `POST /v1/control/refunds` | Release A | Stage 2 | AT09 |
| **PAY 004** | Provider console shows aging, retries, payment allocation, disputes, refund history, next renewal, and collection owner. | Provider control API & console | Release A | Stage 2 | AT03, AT09 |

---

## 3. Entitlement & Module Lifecycle Requirements

| Req ID | Summary | Technical Ref | Release | Stage | Acceptance Case(s) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **ENT 001** | Central policy service: allow only when membership is active, tenant service state allows operation, current entitlement permits feature, role permits action, data scope matches, and quota is available. Enforced on API, workers, exports, integrations. | `TECH ENT 001`, `GET /v1/me/capabilities` | Release A | Stage 1 | AT01, AT04, AT08 |
| **ENT 002** | Enabling a module validates dependencies (e.g., Payroll→HR+Finance, Mfg→Inv+Proc+Finance, POS→Inv+Sales+Finance, Quality→Inv), runs config checks, allocates quotas, records effective entitlement. | `TECH ENT 001`, Module manifest & dependency engine | Release A | Stage 1 | AT01, AT02 |
| **ENT 003** | Disablement offers scheduled read-only or full disablement; preview lists open transactions & dependent modules; financial records preserved; background tasks recheck access before commit. | `TECH ENT 001`, Disable preview | Release A | Stage 1 (preview/rules), Stage 2+ (open tx check) | AT02, AT08 |
| **ENT 004** | Permission/entitlement changes effective within 60s. User deactivation revokes sessions/tokens within 60s. Concurrent seat invitations atomic; reserved invitations expire after 7 days. | `TECH ENT 001`, `TECH SEC 001`, Atomic quota reservation | Release A | Stage 1 | AT07, AT08 |

---

## 4. Finance & Connected Business Workflow Requirements

| Req ID | Summary | Technical Ref | Release | Stage | Acceptance Case(s) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **FIN 001** | Balanced posted journals in entity functional currency; NUMERIC decimal arithmetic only; FX snapshots, rounding, realised/unrealised FX; atomic block on unbalanced post. | `TECH FIN 001`, `POST /v1/erp/journals/{id}/post` | Release A | Stage 3 | AT05 |
| **FIN 002** | Immutable posted transactions; corrections via linked reversals; closed periods require authorised reopen with audit & reason. | `TECH FIN 001` | Release A | Stage 3 | AT05 |
| **FIN 003** | Traceable source posting references (`tenant_id, legal_entity_id, source_type, source_id, posting_purpose` unique); posting a source twice cannot create a duplicate journal. | `TECH FIN 001` | Release A | Stage 3 | AT05 |
| **FIN 004** | Receivable/payable allocations, partial settlement, credit notes, aging, cash/bank reconciliation with explicit adjustment entries. | `TECH FIN 001` | Release A | Stage 3 | AT05, AT06 |
| **FIN 005** | Trial balance, balance sheet, income statement, cash flow, and general ledger reconcile for same entity, date range, and currency basis. | `TECH FIN 001`, Operational read models | Release A | Stage 3 | AT05, AT11 |
| **FIN 006** | Fiscal years, tax codes, invoice numbering, rounding, chart templates, retention are entity settings governed by activated country pack. No global statutory compliance claim. | `TECH FIN 001`, Country pack manifest | Release A | Stage 3 (framework), Release C+ (packs) | AT05, AT11 |
| **FLOW 001** | Quote to cash: lead → quotation → approved sales order → stock reservation → dispatch → invoice → receipt & reconciliation; partial delivery/invoicing & returns linked. | `POST /v1/erp/sales-orders`, Posting service | Release A | Stage 3 | AT05, AT06, AT10 |
| **FLOW 002** | Procure to pay: requisition → RFQ/PO → goods receipt → supplier bill → 3-way match → payment approval & bank rec; tolerance exceptions block release. | Procurement & Finance services | Release A | Stage 3 | AT06 |
| **FLOW 003** | Stock control: receive, reserve, pick, transfer, count by warehouse; block negative stock by default; weighted average valuation; lot/serial/expiry entitlement-gated; atomic concurrent picks. | `TECH FIN 001`, Inventory service | Release A | Stage 3 | AT05, AT06, AT11 |
| **FLOW 004** | Payroll: contract + attendance → draft payroll → validation → preparer review → separate approval → posting → bank output & payslips; requires validated country pack. | HR/Payroll services + country pack | Release C | Stage 5 | AT01, AT04 |
| **FLOW 005** | Production: approved BOM + routing → demand → production order → material issue → output/scrap → quality release → WIP & costing; material traceability. | Manufacturing & Quality services | Release C | Stage 5 | AT02 |
| **FLOW 006** | Project to invoice: budget + resources → tasks → approved time/expenses → milestone/billable invoice → profitability; prevent duplicate billing. | Projects & Finance services | Release B | Stage 4 | AT05 |

---

## 5. Portals, Support, Migration, Operations & NFRs

| Req ID | Summary | Technical Ref | Release | Stage | Acceptance Case(s) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **POR 001** | Customer portal: linked orders, delivery milestones, invoices, receipts, claims, returns, refund status; distinct state machines; internal notes hidden. | `GET /v1/portal/orders` | Release B | Stage 4 | AT04 |
| **POR 002** | Supplier portal: authorised RFQs, POs, quotations, accepted invoices, payment status for linked account; verified contact ownership + tenant approval. | Supplier portal endpoints | Release B | Stage 4 | AT04 |
| **POR 003** | Employee self-service: own profile requests, attendance, leave, expenses, payslips; distinct portal seats, never implicit internal ERP access. | ESS portal endpoints | Release B | Stage 4 | AT04 |
| **SUP 001** | Support tickets with category, severity, owner, SLA clock, attachments, history, escalation, resolution confirmation; separate provider support vs tenant customer claims queues. | Support service | Release B | Stage 4 | AT04 |
| **MIG 001** | Import templates (customers, suppliers, items, opening balances, stock, employees) with validation preview, duplicate detection, error files, batch IDs, dry run, and signed reconciliation. | Worker import pipeline | Release A (core), B/C (extended) | Stage 3 / Stage 7 | AT11 |
| **OPS 001** | Audit evidence, backup/restore procedures, monitoring, incident response, controlled releases, rollback instructions; backups accepted only after isolated restore drill. | IaC, runbooks, restore drill | Release A | Stage 7 | AT12 |
| **NFR 001** | Proposed 99.9% monthly availability target (configurable SLA). | Observability & synthetic journeys | Release A | Stage 7 | AT12 |
| **NFR 002** | Interactive reads p95 < 2s, writes < 3s under load profile (500 tenants, 10k users, 1k concurrent, 100 rps for 60m); async large exports. | Load profile & `POST /v1/exports` | Release A | Stage 7 | AT12 |
| **NFR 003** | Proposed recovery baseline: RPO 15 min, RTO 4 hours demonstrated in isolated drill. | Backup/PITR + restore drill | Release A | Stage 7 | AT12 |
| **NFR 004** | Strict tenant and entity isolation across API, DB (PostgreSQL RLS + non-owner role + tenant FKs), cache, search, object storage, portals, and exports. | `TECH SEC 001` | Release A | Stage 1 (core), all stages | AT04, AT10 |
| **NFR 005** | WCAG 2.2 AA accessibility, keyboard navigation, EN LTR + Modern Standard Arabic RTL mirroring, responsive desktop/tablet/mobile, tested print layouts, reduced motion logo. | Frontend design system | Release A | Stage 1 (shell), all stages | AT10 |

---

## 6. Module Scope to Release Mapping (M01–M16)

| Module | Name | Release | Stage | Package Eligibility |
| :--- | :--- | :--- | :--- | :--- |
| **M01** | Finance & Accounting | Release A | Stage 3 | Starter (basic), Business+ (advanced) |
| **M02** | CRM & Sales | Release A | Stage 3 | Starter+ |
| **M03** | Procurement | Release A | Stage 3 | Starter (basic), Business+ (advanced) |
| **M04** | Inventory & Warehouse | Release A | Stage 3 | Starter (basic), Business+ (advanced) |
| **M05** | Human Resources | Release B | Stage 4 | Business+ |
| **M06** | Payroll | Release C | Stage 5 | Add-on (requires validated country pack) |
| **M07** | Projects & Services | Release B | Stage 4 | Business+ |
| **M08** | Retail & POS | Release C | Stage 5 | Add-on |
| **M09** | Manufacturing | Release C | Stage 5 | Add-on |
| **M10** | Assets & Maintenance | Release B | Stage 4 | Business+ |
| **M11** | Quality Management | Release C | Stage 5 | Add-on |
| **M12** | Commerce & Portals | Release B | Stage 4 | Business+ |
| **M13** | Documents & Approvals | Release A (core), B (full) | Stage 1/3/4 | Shared (all packages) |
| **M14** | BI & Reporting | Release A (core), B/D (full) | Stage 1/3/6 | Shared (all packages) |
| **M15** | Group & Enterprise | Release D | Stage 6 | Enterprise |
| **M16** | Platform & Integrations | Release A | Stage 1/2 | Shared (all packages) |
