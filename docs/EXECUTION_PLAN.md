# Execution Plan

> **Status (2026-12-05):** Specification sections 1–23 integrated. The seven phases of §23 govern (decision D-009). **Phase 1 gate is met**; three Phase 1 items remain open and do not block Phase 2. Live status: [`../TASKS.md`](../TASKS.md).

## How to read this

- Seven phases. Each ends with a **gate**: named acceptance scenarios pass as automated tests.
- A phase is not done until its gate is green. Later phases do not start on a red gate.
- Work items are in `../TASKS.md` with matching IDs (`P1-001` …), each with priority, dependencies, acceptance criteria and verification.
- Each phase below lists objective, deliverables (features), dependencies, gate (acceptance and testing) and risks.
- Estimates are working days for one full-time developer. They are rough planning figures, not commitments.

## Summary

| Phase | Delivers | Gate | Estimate |
|---|---|---|---|
| 1 — Foundation | Login, users, roles, permissions, shell, notifications core, files core, audit | Authorization suite (base) | 5–7 days |
| 2 — Projects and people | Customers, buildings, projects, chief accounts, assignments, tasks | Scenarios **A**, **B** | 7–9 days |
| 3 — Elevator installation | Elevator profiles, milestones, evidence categories, final completion and review | Scenario **C** | 6–8 days |
| 4 — Client portal | Client accounts, portal dashboard, request submission | Scenario **D** | 4–6 days |
| 5 — Maintenance operations | Admin review, scheduling, assignment, execution, reports, validation, history | Scenarios **E**, **F**, **G** | 8–11 days |
| 6 — Business management | Inventory, suppliers, purchasing, finance, invoices, payments, profitability, handover | Stock and money reconcile; finance isolation | 10–15 days |
| 7 — Advanced capabilities | External notification channels, reporting, analytics, row-level security, hardening | Full regression + security review | 6–9 days |

Total for phases 1–5 (everything in sections 12–22): **30–41 working days**.

## Adjustments to the specification's order

| Change | Reason |
|---|---|
| In-app notifications move from Phase 7 to Phase 1 | Scenario B step 3 ("chief receives a notification") is a Phase 2 gate |
| Audit log and append-only history start in Phase 1 | Traceability cannot be added afterwards without losing early history |
| Private file storage starts in Phase 1 | Task attachments (Phase 2) and all evidence depend on it |
| Minimal elevator record in Phase 2, full profile in Phase 3 | Tasks can reference an elevator from the start |
| Parts used are free-text in Phase 5, linked to inventory in Phase 6 | Inventory does not exist yet in Phase 5 |

Phase 7 keeps: email and other external delivery, reporting, analytics, audit viewer improvements, row-level security, production hardening.

---

## Phase 1 — Foundation

**Status:** gate met on 2026-12-05. Open: dashboard KPI components (P1-019), role configuration screen (P1-020), entry-point enumeration (P1-021), CI (P1-022).

**Goal:** a logged-in user lands in the right area and can do only what their role allows.

Deliverables:

1. Project scaffold, database, migrations, local object storage, CI running tests
2. Users, sessions, password login, forced password change, invitation and reset tokens
3. Roles, permissions, role-permission matrix, seeded defaults, first Super Admin
4. Policy layer (`can`) and scope builders; `AccessContext` on every server entry point
5. Application shell with three areas (`/admin`, `/field`, `/portal`) and role-based redirect
6. Notification core: table, create-in-transaction helper, bell, list, read/unread
7. File core: upload, metadata, authorized download via signed URL
8. Audit log writer and append-only triggers
9. User management screens (list, create, deactivate, reset, role assignment)

**Gate:**

- Base authorization suite passes: every role is denied every entry point outside its permissions.
- A deactivated user's existing session stops working immediately.
- A file cannot be downloaded without access to its parent record.

## Phase 2 — Projects and people

**Goal:** an admin sets up work and a chief executes tasks.

**First vertical slice (specification §9 step 4):** create a customer and building, create a project for them, see it in the list, open its detail, add elevators, see status.

Deliverables:

1. Customers, contact persons and buildings (create, edit, list)
2. Projects with references, configurable stages, statuses, minimal elevator records; project list, detail tabs, header search
3. Project chief accounts with employee profiles (create by password or invite)
4. Project assignment and reassignment with history
5. Field dashboard: my projects, my tasks by state, overdue, upcoming deadlines, recent activity
6. Tasks: create, assign, state machine, progress notes, photos, attachments, history
7. Task review (approve / reject with reason)
8. Admin global task views and statistics
9. Daily job: deadline-approaching and overdue notifications

**Gate:** Scenario **A** and Scenario **B** pass end to end.

## Phase 3 — Elevator installation

**Goal:** a project is completed only through evidence and approval.

Deliverables:

1. Full elevator profiles and technical specifications
2. Project milestones and progress tracking
3. Evidence categories: admin configuration, required flag, per-elevator flag
4. "Submit Final Completion": form, multi-photo upload by category, documents, server-side preconditions
5. Admin completion review: gallery, report, task history, elevator records, four decisions
6. Resubmission pre-filled from the previous submission; submission history view
7. Database guards: completed status only through approval; reviewer ≠ submitter; frozen submissions

**Gate:** Scenario **C** passes, including the reject → correct → resubmit → approve path, with both submissions still viewable.

## Phase 4 — Client portal

**Goal:** a client logs in, sees only their own estate, and submits a request.

Deliverables:

1. Client accounts linked to a customer, with optional building restriction
2. Portal shell and dashboard
3. Buildings and elevators (read-only, scoped)
4. Maintenance request form with attachments and reference generation
5. Confirmation screen; request list and detail with computed status
6. Message thread on a request (client-visible side)
7. Request appears in the admin list (minimal list; full module in Phase 5)

**Gate:**

- Scenario **D** passes.
- Client isolation suite passes: client of customer X cannot read or reference any building, elevator, request or file of customer Y.

## Phase 5 — Maintenance operations

**Goal:** from request to validated intervention, with complete history.

Deliverables:

1. Admin request list with all filters
2. Request detail: client, building, elevator, history of the elevator, previous requests, contracts, interventions
3. Decisions: approve, reject, request information, propose date, confirm appointment, reschedule, internal notes
4. Assignment and reassignment to a chief
5. Field: my interventions, intervention detail with original request, elevator data and history
6. Execution: start, draft report, parts used, before / during / after photos, start and end times
7. Report submission and versioning
8. Admin validation: approve, reject, request information, approve with follow-up
9. Elevator maintenance history (admin and client views); request timeline
10. Client notifications and portal updates across the whole flow

**Gate:** Scenarios **E**, **F** and **G** pass, and the full chain D → E → F → G runs as one test.

## Phase 6 — Business management

**Goal:** stock and money are traceable and tie back to projects and interventions.

Deliverables:

1. Suppliers; inventory catalogue and locations; stock movements as the only way quantities change
2. Purchase records; low-stock alerts on the dashboard
3. Material allocation to projects; parts used in interventions linked to stock
4. Customer invoices and payments; outstanding balances; TND default, exact decimals
5. Supplier invoices; project and operational expenses
6. Project profitability and financial reports; financial KPIs on the dashboard
7. Finance role screens, isolated from technical administration
8. Handover and after-sales workflow for completed projects

**Gate:**

- Stock on hand always equals the sum of movements (property test).
- Invoice totals, payments and outstanding balances reconcile to the last millime in tests.
- Finance cannot reach technical administration; non-finance roles cannot reach financial data.

**Blocked item:** invoice numbering, taxes and legal layout wait for the company (Q-03).

## Phase 7 — Advanced capabilities

Deliverables:

1. External notification delivery (email first) as a worker reading notification rows
2. Reporting and analytics: task statistics, chief performance, maintenance volumes, response times
3. Audit viewer for admins
4. Row-level security on client-reachable tables
5. Production hardening: backups and restore test, rate limits, security headers, error monitoring, upload scanning, performance pass on lists
6. Accessibility and mobile polish

**Gate:** full regression (all scenarios, all authorization suites) green; restore-from-backup rehearsed once; security checklist in `ARCHITECTURE.md` §10 verified.

---

## Dependencies

```
P1 Foundation
 └─► P2 Projects & people ─► P3 Installation ─────────────┐
       └─► P4 Client portal ─► P5 Maintenance operations ─┼─► P6 Business ─► P7 Advanced
                                                          ┘
```

Phase 4 needs customers, buildings and elevators (Phase 2 minimum) but not Phase 3. Phases 3 and 4 can be swapped or run in parallel if a second developer is available.

## Risks

| Risk | Mitigation |
|---|---|
| Business rules still unknown (operating model, taxes, contract pricing) | Listed in `ASSUMPTIONS.md`; built as configuration with documented defaults |
| Authorization gaps as entry points multiply | The authorization suite enumerates entry points automatically and fails on any that is untested |
| Photo upload from phones on poor connections | Client-side resize, per-file upload with retry, visible per-file progress; tested with network throttling |
| Status duplication between request and intervention | Single computed overview view; no stored copy |
| History lost through edits | Append-only triggers from Phase 1; versioned submissions and reports |

## Working method per feature

1. Write the state-machine and policy unit tests.
2. Write the migration with its constraints and triggers.
3. Implement the service (transaction, history, audit, notifications).
4. Add the authorization tests for each new entry point.
5. Build the screens.
6. Extend the scenario's end-to-end test.
