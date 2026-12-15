# ERP+ Module Readiness & Commercial Availability Register (Stage 7 Sign-Off)

**Date:** 2026-12-15  
**Governance Rule:** Engineering readiness (`VERIFIED` in local automated/sandbox test suites) is published **separately** from commercial availability. Production GA requires: (1) PostgreSQL 16 + Redis + S3 production hosting & load profile verification (500 tenants / 100 rps for 60m), (2) live PSP credentials, (3) advisor-signed country packs for statutory tax/payroll, and (4) independent penetration test.

| Module | Name | Engineering Readiness | Commercial Availability | Verified Evidence |
| :--- | :--- | :--- | :--- | :--- |
| **M16** | Platform & Integrations | **Verified (Local)** | Preview (Sandbox) | Stage 1 Gate + QA/Security (14 tests) |
| **M01** | Finance & Accounting | **Verified (Local)** | Preview (Sandbox) | Stage 3 Gate + QA/Security (`AT05`, `FIN 001–005`) |
| **M02** | CRM & Sales | **Verified (Local)** | Preview (Sandbox) | Stage 3 Gate + QA/Security (`FLOW 001`) |
| **M03** | Procurement | **Verified (Local)** | Preview (Sandbox) | Stage 3 Gate + QA/Security (`FLOW 002`, `AT06`) |
| **M04** | Inventory & Warehouse | **Verified (Local)** | Preview (Sandbox) | Stage 3 Gate + QA/Security (`FLOW 003`, weighted avg) |
| **M05** | Human Resources | **Verified (Local)** | Preview (Sandbox) | Stage 4 Gate + QA/Security (privacy & leave SoD) |
| **M06** | Payroll | **Verified (Sandbox Pack Only)** | **Unavailable (Awaiting Validated Country Packs)** | Stage 5 Gate + QA/Security (`FLOW 004`) |
| **M07** | Projects & Services | **Verified (Local)** | Preview (Sandbox) | Stage 4 Gate (`FLOW 006` no-duplicate billing) |
| **M08** | Retail & POS | **Verified (Online Baseline)** | **Unavailable (Offline Conflict Spec Pending)** | Stage 5 Gate + QA/Security (sessions, sales, returns) |
| **M09** | Manufacturing | **Verified (Local)** | Preview (Sandbox) | Stage 5 Gate + QA/Security (`FLOW 005` BOM/WIP/scrap) |
| **M10** | Assets & Maintenance | **Verified (Local)** | Preview (Sandbox) | Stage 4 Gate + QA/Security (assets & work orders) |
| **M11** | Quality Management | **Verified (Local)** | Preview (Sandbox) | Stage 5 Gate + QA/Security (release holds) |
| **M12** | Commerce & Portals | **Verified (Local)** | Preview (Sandbox) | Stage 4 Gate + QA/Security (`POR 001`, `POR 002`, `SUP 001`) |
| **M13** | Documents & Approvals | **Core Verified** | Preview (Sandbox) | Approval SoD across billing, HR, payroll, bills |
| **M14** | BI & Reporting | **Core Verified** | Preview (Sandbox) | Billing aging, Trial Balance, Statements, Exports |
| **M15** | Group & Enterprise | **Verified (Local)** | Preview (Sandbox) | Stage 6 Gate (FX translation, eliminations, SSO) |
