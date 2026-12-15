# ERP+ Module Dependency Graph & Readiness Register

**Stage:** Stage 0 — Discovery  
**Version:** 1.0  
**Date:** 2026-12-15  
**Related Requirements:** `ENT 002`, `ENT 003`, `BRD PKG 001`, `BRD PKG 002`

> **Governance Rule:** Module **engineering readiness** is tracked separately from **commercial availability**. Modules not marked `VERIFIED` / `READY` remain unavailable for sale and are never presented as working features in a production demo.

---

## 1. Module Dependency Graph

```mermaid
flowchart TD
    M16["M16 Platform & Integrations (Shared)"]
    M13["M13 Documents & Approvals (Shared)"]
    M14["M14 BI & Reporting (Shared)"]

    M01["M01 Finance & Accounting"]
    M02["M02 CRM & Sales"]
    M03["M03 Procurement"]
    M04["M04 Inventory & Warehouse"]

    M05["M05 Human Resources"]
    M07["M07 Projects & Services"]
    M10["M10 Assets & Maintenance"]
    M12["M12 Commerce & Portals"]

    M06["M06 Payroll (+ Country Pack)"]
    M08["M08 Retail & POS"]
    M09["M09 Manufacturing"]
    M11["M11 Quality Management"]

    M15["M15 Group & Enterprise"]

    M01 --> M16
    M02 --> M01
    M02 --> M04
    M03 --> M01
    M03 --> M04
    M04 --> M01

    M05 --> M16
    M05 --> M13
    M07 --> M01
    M07 --> M05
    M10 --> M01
    M10 --> M04
    M12 --> M02
    M12 --> M03

    M06 --> M05
    M06 --> M01
    M08 --> M04
    M08 --> M02
    M08 --> M01
    M09 --> M04
    M09 --> M03
    M09 --> M01
    M11 --> M04
    M11 -. optional .-> M09

    M15 --> M01
    M15 --> M14
```

---

## 2. Module Readiness & Commercial Availability Register

| Module Key | Name | Required Dependencies | Optional Dependencies | Target Stage / Release | Engineering Readiness | Commercial Availability |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **M16** | Platform & Integrations | None (Core) | — | Stage 1 / Release A | In Progress (Stage 1) | Unavailable |
| **M13** | Documents & Approvals | M16 | — | Stage 1–4 / Release A | Planned | Unavailable |
| **M14** | BI & Reporting | M16 | — | Stage 1–6 / Release A | Planned | Unavailable |
| **M01** | Finance & Accounting | M16 | M13 | Stage 3 / Release A | Not Started | Unavailable |
| **M02** | CRM & Sales | M16, M01, M04 | M13 | Stage 3 / Release A | Not Started | Unavailable |
| **M03** | Procurement | M16, M01, M04 | M13 | Stage 3 / Release A | Not Started | Unavailable |
| **M04** | Inventory & Warehouse | M16, M01 | — | Stage 3 / Release A | Not Started | Unavailable |
| **M05** | Human Resources | M16, M13 | — | Stage 4 / Release B | Not Started | Unavailable |
| **M07** | Projects & Services | M16, M01, M05 | M13 | Stage 4 / Release B | Not Started | Unavailable |
| **M10** | Assets & Maintenance | M16, M01, M04 | — | Stage 4 / Release B | Not Started | Unavailable |
| **M12** | Commerce & Portals | M16, M02, M03 | M01 | Stage 4 / Release B | Not Started | Unavailable |
| **M06** | Payroll | M16, M05, M01, Validated Country Pack | — | Stage 5 / Release C | Not Started | Unavailable |
| **M08** | Retail & POS | M16, M04, M02, M01 | — | Stage 5 / Release C | Not Started | Unavailable |
| **M09** | Manufacturing | M16, M04, M03, M01 | M11 | Stage 5 / Release C | Not Started | Unavailable |
| **M11** | Quality Management | M16, M04 | M09 | Stage 5 / Release C | Not Started | Unavailable |
| **M15** | Group & Enterprise | M16, M01, M14 | — | Stage 6 / Release D | Not Started | Unavailable |

---

## 3. Dependency Enforcement Rules (`ENT 002`, `ENT 003`, `AT02`)

1. **Enablement Validation:** Enabling module `X` checks that every required dependency in `module_dependencies` is active (or being enabled in the same atomic change) and that `X` is marked commercially available for the target environment.
2. **Disablement Conflict Detection:** Disabling module `Y` scans all currently enabled modules for reverse dependencies. Example (`AT02`): attempting to disable `M04` (Inventory) while `M09` (Manufacturing) or `M08` (POS) is active returns `409 Conflict` with error code `MODULE_DEPENDENCY_CONFLICT` listing the blocking modules.
3. **Data Preservation:** Disabling a module never deletes historical records; affected operational writes become denied while authorised historical reads/reversals remain permitted under contract.
4. **Global Kill Switch:** Provider super admins can toggle an emergency feature kill switch (`kill_switches`) to halt hazardous actions immediately without mutating commercial entitlement contracts.
