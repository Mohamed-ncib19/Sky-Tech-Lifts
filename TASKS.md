# Tasks

Single source of truth for implementation progress. Updated after every milestone.

**Status:** `[ ]` not started · `[~]` in progress · `[x]` completed and verified · `[!]` blocked
**Priority:** P0 must have for the phase gate · P1 should have · P2 can follow
A task is `[x]` only when its verification has been run and passed. Generated code alone does not count.

**Working mode since 2026-12-06 (user's request):** the remaining modules were implemented without automated tests, without browser runs and without commits. A row marked `[~]` with "Implemented, not tested" has its code in place and needs a check by hand or its tests before it becomes `[x]`.

**Current phase:** 5 (maintenance operations), started 2026-12-06: decisions on a request, the appointment and the assignment (`tests/e2e/scenario-e.spec.ts`, 5 of 5, run alone), then carrying out the visit, the report, its validation with the correction loop and the client's view of the work done (`tests/e2e/scenario-f.spec.ts`, 4 of 4, run alone) are built. The request timeline and the maintenance history of each elevator, for the administration, the chief and the client, are built too (`tests/e2e/scenario-g.spec.ts`, 4 of 4, run alone; it is also the chain D to G: one request from the client to client-visible history). Not covered in a browser: the follow-up visit (service tests only). The request list has its filters (MRQ-02). Maintenance contracts and the visits planned under them are built (`tests/e2e/scenario-h.spec.ts`, 4 of 4, run alone). Open in Phase 5: "propose another date" (MRQ-07, waits for the answer to Q-09) and the gate run of scenarios D to G together. **Phase 4** gate passed on 2026-12-06: Scenario D (client account, request with photo, confirmation, administration sees it at once, another customer sees nothing) runs end to end in the browser, alone (`pnpm exec playwright test tests/e2e/scenario-d.spec.ts`, 3 of 3). Open from Phase 3: elevator profile page (P3-001), milestones (P3-002), documents module (P3-008). **Interface rebuilt and live updates added on 2026-12-05 (section "Across phases"): unit, integration, build and screenshots pass; the browser tests were rewritten for the new screens and must be run once (`pnpm test:e2e`) before the Phase 2 and Phase 3 gates count as passed again.** **Next:** that run, then Phase 5: the administration decides on a request, sets the appointment and assigns the visit (Scenario E).

Requirement IDs refer to `docs/REQUIREMENTS.md`. Scenarios A–G are in `docs/TESTING_STRATEGY.md` §4.

---

## Phase 1 — Foundation

| Status | ID | Task | Pri | Depends on | Acceptance criteria | Verification |
|---|---|---|---|---|---|---|
| [x] | P1-001 | Repository and environment audit | P0 | – | Findings recorded in `PROJECT_OVERVIEW.md` | Document reviewed against `ls`, tool versions |
| [x] | P1-002 | Stack selection and architecture | P0 | P1-001 | Options compared, decision recorded | `DECISIONS.md` D-001..D-014 |
| [x] | P1-003 | Project initialization (Next.js, TypeScript, Tailwind, lint) | P0 | P1-002 | App builds types and lints clean | `pnpm typecheck`, `pnpm lint` |
| [x] | P1-004 | Database: dev cluster, Prisma, migrations, test database | P0 | P1-003 | `pnpm db:start` + migrations give a working schema | Integration suite runs against real PostgreSQL |
| [x] | P1-005 | Password hashing and token helpers | P0 | P1-003 | Salted scrypt; tokens stored hashed | `tests/unit/password.test.ts` |
| [x] | P1-006 | Sign-in, sessions, sign-out, lockout | P0 | P1-004, P1-005 | Email or username; lock after 5 failures; session revocable | `tests/integration/auth.test.ts` |
| [x] | P1-007 | Forced password change, invitation link, reset link | P0 | P1-006 | Single-use, expiring links; initial password must be replaced (CHF-02, CHF-03, CHF-08) | `auth.test.ts`, e2e tests 5 and 8 |
| [x] | P1-008 | Roles, permissions, default matrix, seed | P0 | P1-004 | Seven roles; matrix in database; customised matrix survives re-seed (RBAC-01..09) | `policy.test.ts`, `access-control.test.ts` |
| [x] | P1-009 | Access context and `can()` policy; area rules | P0 | P1-008 | Permission union over active roles; three areas separated | `areas.test.ts`, `access-control.test.ts` |
| [x] | P1-010 | Employee accounts service (create, profile, roles, activate, deactivate, reset) | P0 | P1-008 | Only authorized admins; deactivation ends sessions at once (CHF-01..10, CHF-17) | `accounts.test.ts` |
| [x] | P1-011 | Audit log, append-only | P0 | P1-004 | Every account change audited; update and delete rejected by the database (NFR-04, NFR-06) | `accounts.test.ts` "audit log" |
| [x] | P1-012 | Reference number generator | P1 | P1-004 | Unique under 20 concurrent calls | `references.test.ts` |
| [x] | P1-013 | Private file storage service and download route | P0 | P1-004 | Type from content; size cap; no access without the parent record (NFR-02) | `files.test.ts`, e2e test 2 |
| [x] | P1-014 | Notification service (create in transaction, by permission, read state) | P0 | P1-008 | Exists only if the change committed; recipients by permission (NTF-01) | `notifications.test.ts` |
| [x] | P1-015 | Application shell: sidebar, header, phone layout, three areas | P0 | P1-009 | Design per specification §6; role-based landing | e2e tests 1, 5, 6; screenshots reviewed |
| [x] | P1-016 | Sign-in, change-password, invitation and reset screens | P0 | P1-007 | Clear errors; works on a phone | e2e tests 3, 5, 8, 9 |
| [x] | P1-017 | Employees module screens (list, add, detail) | P0 | P1-010, P1-015 | Admin creates a chief; chief cannot open it | e2e tests 4, 6, 7 |
| [x] | P1-018 | Notifications page and unread counter | P1 | P1-014, P1-015 | Opening a notification marks it read and follows its link | `notifications.test.ts`; page renders in e2e run |
| [x] | P1-019 | Dashboard foundation: KPI card, status badge and project lists on real data | P0 | P1-015 | Reusable components; no hardcoded numbers; figures hidden without permission (DSH-01, DSH-05, DSH-06) | `projects.test.ts` "admin dashboard"; e2e "the dashboard shows figures counted from the database" |
| [~] | P1-020 | Role and permission configuration screen (Super Admin) | P1 | P1-008 | Matrix editable; changes audited (RBAC-02) | Integration + e2e test **2026-12-06:** Implemented, not tested: Settings, Roles and permissions (`/admin/settings/roles`); each change audited (`role.permissions_changed`); rules in A-66. |
| [~] | P1-021 | Authorization suite that enumerates every server entry point | P1 | P1-017 | Suite fails when an entry point has no test | `tests/integration/authorization.test.ts` **2026-12-06, second round:** First part: `tests/unit/entry-points.test.ts` reads the source and fails when a server action or route handler (90 today) does not check the session; it passed. Behaviour tests per role and entry point are still to write. |
| [~] | P1-022 | Continuous integration (lint, types, unit, integration) | P2 | P1-004 | Pipeline green on push | CI run **2026-12-06:** Workflow file written (`.github/workflows/ci.yml`); never run, the repository is not on GitHub. |
| [x] | P1-023 | README with setup instructions | P0 | P1-004 | A new developer can run the app from the README | Commands in README executed in this session |

**Phase 1 gate:** sign-in, role separation, immediate deactivation and private files proven by tests. **Met.** P1-020..P1-022 remain open and do not block Phase 2.

**Suite totals on 2026-12-05:** 153 unit and integration tests, 15 end-to-end tests, all passing; type check, lint and production build clean.

---

## Phase 2 — Projects and people

| Status | ID | Task | Pri | Depends on | Acceptance criteria | Verification |
|---|---|---|---|---|---|---|
| [x] | P2-001 | Customers and contact persons (Module D) | P0 | Phase 1 | Create, edit, list, archive; audited. **Done:** create, list, detail, audit. Edit, archive (refused while work is open, A-50) and contact persons done 2026-12-06. Not built: restoring an archived customer (A-52) | `projects.test.ts` "customers and buildings"; e2e phase 2; `customers.test.ts` (12); `customers.spec.ts` (3 of 3, run alone) |
| [x] | P2-002 | Buildings linked to customers | P0 | P2-001 | A customer has many buildings; a project cannot name a building of another customer (service check and composite foreign key) | `projects.test.ts`; e2e phase 2 |
| [x] | P2-003 | Projects: reference, customer, building, dates, contract value, status (Module B) | P0 | P2-002, P1-012 | Create a project, see it in the list, open its detail; contract value hidden without the right; unassigned people see nothing (PRJ-05). Manager is set with assignments (P2-008) | `projects.test.ts` "projects"; e2e phase 2 |
| [x] | P2-004 | Configurable project stages and milestones | P0 | P2-003 | Stage list editable; a project moves through stages; history kept. **Done:** stage table seeded with the 11 default stages; a new project starts at the first. Moving between stages, the history and editing the list done 2026-12-06 (A-53, A-54). Milestones are P3-002 | `project-stages.test.ts` (12); `project-stages.spec.ts` (3 of 3, run alone) |
| [x] | P2-005 | Elevator records linked to project and building (minimal profile) | P0 | P2-003 | Several elevators per project, each with its own reference; status shown; eight statuses enforced by the database (ELV-02, ELV-03) | `projects.test.ts` "elevators"; e2e phase 2 |
| [x] | P2-006 | Project list with search and filters; header search | P1 | P2-003 | Filter by status, customer, manager. Done 2026-12-06: search by words plus the three filters; the header search is tracked as X-006 | `project-list.test.ts` (6); `project-list.spec.ts` (1 of 1, run alone) |
| [~] | P2-007 | Project detail sections: overview, elevators, tasks, team, documents, finance, activity | P0 | P2-003 | Sections show real data. **Done:** overview, elevators, tasks, team, final completion, activity (2026-12-06). **Open:** documents (P3-008), finance (Phase 6) | e2e phase 2 **2026-12-06:** Implemented, not tested: tabs Milestones, Documents, Materials, Finance and Handover added to the project page. |
| [x] | P2-008 | Project assignments: assign and reassign chief, manager, technicians, with history | P0 | P2-003, P1-010 | Reassignment keeps the old row; chief notified (CHF-05, CHF-06) | Integration tests. Status corrected on 2026-12-06: built earlier, verified by `tests/integration/assignments.test.ts` (13) |
| [x] | P2-009 | Project scope in every query (assigned projects only) | P0 | P2-008 | Chief B cannot read project of chief A: "not found" | Scope suite. Status corrected on 2026-12-06: built earlier, verified by `assignments.test.ts`, `projects.test.ts`, `tasks.test.ts` scope cases |
| [x] | P2-010 | Field dashboard: my projects, my tasks by state, overdue, deadlines, activity (CHF-11..13) | P0 | P2-008, P2-012 | Shows only the chief's own work | e2e Scenario A. Status corrected on 2026-12-06: built earlier, verified by `tests/unit/task-order.test.ts`; field home |
| [x] | P2-011 | Task state machine (pure functions) | P0 | – | Every allowed and refused transition covered | Unit tests. Status corrected on 2026-12-06: built earlier, verified by `tests/unit/task-state.test.ts` |
| [x] | P2-012 | Tasks: create, assign, reassign, history, notification (TSK-01..05, TSK-14) | P0 | P2-011, P2-003 | Reference generated; assignee notified | Integration tests. Status corrected on 2026-12-06: built earlier, verified by `tests/integration/tasks.test.ts` "creating and assigning tasks" |
| [x] | P2-013 | Task execution: start, progress, notes, photos, block, complete (TSK-06, TSK-10) | P0 | P2-012, P1-013 | Notes and photos kept on the task | Integration tests + e2e. Status corrected on 2026-12-06: built earlier, verified by `tasks.test.ts` "working on a task" |
| [x] | P2-014 | Task review: approve, reject with reason; reviewer ≠ assignee (TSK-07, TSK-08) | P0 | P2-013 | Database rejects self-review | Integration tests. Status corrected on 2026-12-06: built earlier, verified by `tasks.test.ts` "reviewing a task", "database guards" |
| [x] | P2-015 | Admin task views and statistics (TSK-11..13) | P1 | P2-012 | By project, by chief, overdue, blocked, upcoming | `task-views.test.ts` (10); `task-views.spec.ts` (1 of 1, run alone). Done 2026-12-06 (A-57) |
| [x] | P2-016 | Daily job: deadline and overdue notifications without duplicates | P1 | P2-012 | Second run on the same day creates nothing | Integration tests **2026-12-06:** Done: `src/modules/tasks/reminders.ts`, run hourly by `src/jobs/daily.ts` (A-58). Verified by `tests/integration/task-reminders.test.ts` and `tests/unit/daily-jobs.test.ts`. |
| [~] | P2-017 | Chief work and performance history page (CHF-09) | P2 | P2-012 | Counts of projects, tasks, approvals, rejections | e2e **2026-12-06:** Work history tab on the employee page (A-59). Figures verified by `tests/integration/work-history.test.ts`; the browser scenario was not written. |
| [~] | P2-018 | Admin dashboard KPIs: active projects, delayed projects, upcoming deadlines, recent activity | P1 | P2-003, P1-019 | Numbers match the database. **Done:** active, delayed, completed projects; elevators; installations in progress; recent and delayed lists. Activity feed done 2026-12-06 (P2-019). **Open:** upcoming deadlines | `projects.test.ts` "admin dashboard" **2026-12-06:** Added: due this week, recent activity, money figures, low stock. The new panels are not tested. |
| [x] | P2-019 | Activity feed (dashboard and project detail) read from the audit log | P1 | P2-003 | Shows who did what, newest first, within the viewer's scope . Done 2026-12-06: project tab "Activity" and dashboard "Recent activity" (A-55) | `activity.test.ts` (unit 4, service 8); `activity.spec.ts` (1 of 1, run alone) |
| [x] | P2-020 | Elevators list page across projects (sidebar entry "Elevators") | P1 | P2-005 | Filter by status and building | `elevator-list.test.ts` (5); `elevator-list.spec.ts` (1 of 1, run alone). Done 2026-12-06 (A-56) |
| [x] | P2-021 | Independent modules with enforced boundaries (D-015) | P0 | P2-003 | Each module used only through its index; no foreign-table query; no circular dependency | `tests/unit/module-boundaries.test.ts` (9 tests), ESLint rule |
| [x] | P2-022 | Interface rebuilt on the Astryx design system (D-016) | P0 | P1-019 | Every screen uses Astryx components and the project theme; phone layout usable | `astryx doctor --built .` 0 failures; 17 e2e tests; screenshots at 1360 px and 390 px |
| [x] | P2-023 | New project in one step: customer, building and planned elevators in the same transaction | P0 | P2-003 | Nothing is saved when any part is invalid; a person without `customer.manage` cannot create a customer this way | `tests/integration/project-setup.test.ts`, e2e "a project brings its new customer…" |
| [~] | P2-G | **Gate:** Scenario A and Scenario B pass end to end | P0 | all above | – | `tests/e2e/scenario-a-b.spec.ts` exists and passed before the interface was rebuilt; rewritten for the new screens, **not run since** |

---

## Phase 3 — Elevator installation

| Status | ID | Task | Pri | Depends on | Acceptance criteria | Verification |
|---|---|---|---|---|---|---|
| [~] | P3-001 | Full elevator profile: type, manufacturer, capacity, floors, speed, warranty, extensible specifications (Module C) | P0 | P2-005 | Profile page; eight statuses | Integration tests + e2e  **Done:** status change by an administrator (eight statuses), audited. **Done 2026-12-06:** profile page `/admin/elevators/[id]` with type, make, capacity, floors, installation and warranty dates, and the maintenance history. **Open:** editing the profile, speed, specifications, status history table. **2026-12-06:** Implemented, not tested: Edit profile dialog, speed, free specifications, documents and materials used on the elevator page (A-69). |
| [~] | P3-002 | Milestones and progress tracking on projects | P1 | P2-004 | Progress indicator from milestones | Integration tests **2026-12-06:** Implemented, not tested: Milestones tab with progress (A-60). |
| [x] | P3-003 | Evidence categories: configuration, required flag, per-elevator flag (CMP-05) | P0 | Phase 2 | Admin edits categories | Integration tests  `/admin/settings/completion-evidence`; `tests/integration/completions.test.ts`. |
| [x] | P3-004 | Completion submission tables and database guards (CMP-01, CMP-14, CMP-16) | P0 | P3-003 | One pending per project; frozen once submitted; reviewer ≠ submitter; completed status only through approval | Guard tests with raw SQL  Guards tested with direct database writes (6 tests). |
| [x] | P3-005 | "Submit Final Completion": form, photos by category, documents, preconditions (CMP-02..04, CMP-06, CMP-07) | P0 | P3-004, P1-013 | Refused while a required category or task is missing | Integration tests + e2e  Integration tests + e2e C1–C4. |
| [x] | P3-006 | Admin review: gallery, report, task history, four decisions (CMP-08..12) | P0 | P3-005 | Reason mandatory unless approving; effects applied in one transaction | Integration tests + e2e  Integration tests + e2e C5–C7. |
| [x] | P3-007 | Resubmission and submission history (CMP-13) | P0 | P3-006 | Earlier submissions stay viewable | e2e  e2e C8–C9. |
| [~] | P3-008 | Documents module: upload, categories, link to project or elevator (Module I) | P1 | P1-013 | Access follows the linked record | Integration tests **2026-12-06:** Implemented, not tested: documents filed under a project or an elevator, six kinds, permission `document.upload` (A-61). |
| [x] | P3-G | **Gate:** Scenario C passes (reject → resubmit → approve) | P0 | all above | – | `tests/e2e/c-…`  `tests/e2e/scenario-c.spec.ts` (6 tests). |

---

## Across phases — Experience and live updates (requested 2026-12-05)

| Status | ID | Task | Priority | Depends on | Acceptance | Verification |
|---|---|---|---|---|---|---|
| [~] | X-001 | Live updates: changes announced by the database inside their transaction, streamed to open screens (D-017) | P0 | P1 audit, notifications | A saved change shows on another person's open screen without a reload; nothing announced on rollback; stream refused without a session | `tests/integration/live.test.ts` (5) pass. `tests/e2e/scenario-live.spec.ts` (3) written, **not yet run** (the browser run was stopped for lack of memory). |
| [x] | X-002 | "Needs you" on the administration home (D-018) | P0 | tasks, completions | Only decisions the viewer may take; most blocking first; each row opens where the decision is taken | `tests/integration/attention.test.ts` (5); screenshots |
| [x] | X-003 | Field home "Next up" and ordered work; field navigation at the bottom on a phone; rows instead of tables | P0 | tasks | The first task to open is a correction, then late work, then work in hand | `tests/unit/task-order.test.ts` (6); screenshots at 390 px |
| [~] | X-004 | Forms open from a button (dialog, bottom sheet on a phone) and close when saved | P0 | D-016 | No form is open on a page unless it is the purpose of the page | Screenshots (dialog and bottom sheet opened in a real browser). Browser scenarios A, B, C rewritten to use them, **not yet run**. |
| [~] | X-005 | Project page in parts; task page with one main action | P0 | – | One part at a time, each a link; one large button per task state | Screenshots. Browser scenarios A, B, C rewritten, **not yet run**. |
| [~] | X-006 | Header search across projects, tasks and customers (specification §6) | P1 | – | Results limited to what the viewer may see | Integration tests + e2e **2026-12-06:** Implemented, not tested: search page `/admin/search` reached from the menu, not a header box (A-67). Search icon added to the header of the administration; the menu entry removed. |
| [~] | X-007 | Photo thumbnails generated on upload (galleries load full-size photos today) | P2 | files | A gallery of 20 photos loads small images | Integration test **2026-12-06, second round:** Implemented, not tested: galleries ask for `?size=small`; the small copy (480 px, WebP) is made on first request and kept in storage (A-71). |

---

## Phase 4 — Client portal

| Status | ID | Task | Pri | Depends on | Acceptance criteria | Verification |
|---|---|---|---|---|---|---|
| [x] | P4-001 | Client accounts linked to a customer and buildings (CLP-01..03) | P0 | P2-002 | Admin creates client users | Integration tests |
| [x] | P4-002 | Customer scope in every portal query (CLP-04, CLP-05) | P0 | P4-001 | Customer X cannot read anything of customer Y | Client isolation suite |
| [x] | P4-003 | Portal dashboard, buildings, elevators (CLP-06, CLP-07) | P0 | P4-002 | Phone-first, read-only | e2e |
| [x] | P4-004 | Maintenance request tables, events, messages | P0 | P4-001 | Reference generated; append-only events | Integration tests |
| [x] | P4-005 | Request form, confirmation screen, request list and detail (CLP-08..13) | P0 | P4-004 | Preferred date is not shown as an appointment | e2e |
| [x] | P4-G | **Gate:** Scenario D and client isolation suite pass | P0 | all above | – | `tests/e2e/scenario-d.spec.ts`, `tests/integration/clients.test.ts`, `tests/integration/maintenance-requests.test.ts` |

---

## Phase 5 — Maintenance operations

| Status | ID | Task | Pri | Depends on | Acceptance criteria | Verification |
|---|---|---|---|---|---|---|
| [x] | P5-001 | Request list with filters; request detail with history and contracts (MRQ-01..03) | P0 | Phase 4 | All ten filters work. Done: list, detail, the ten filters (state, client, person, building, date range), elevator history and earlier requests through "Elevator history". Related contracts are shown on the request and on the elevator (done with P5-009) | `tests/integration/maintenance-list.test.ts` (5); `scenario-g.spec.ts` test 5 |
| [x] | P5-002 | Decisions: approve, reject, request information, internal notes (MRQ-04..06, MRQ-10) | P0 | P5-001 | Reason mandatory on rejection; client notified | Integration tests |
| [x] | P5-003 | Propose, confirm and change appointment (MRQ-07, MRQ-08, MRQ-11) | P0 | P5-002 | Preferred date never changes; schedule history kept. Open: "propose another date" before confirming (MRQ-07) | Integration tests + e2e |
| [x] | P5-004 | Assign and reassign intervention to a chief (MRQ-09, MRQ-12, MRQ-13) | P0 | P5-003 | Chief notified; appears on field dashboard | Integration tests + e2e |
| [x] | P5-005 | Intervention state machine; report tables and guards (MEX-09, MEX-10) | P0 | P5-004 | Report versions frozen; reviewer ≠ submitter | Unit + guard tests |
| [x] | P5-006 | Field execution: start, report, parts, photos, times (MEX-01..05) | P0 | P5-005 | Report submitted → pending validation | e2e |
| [x] | P5-007 | Admin validation, correction loop, follow-up visit (MEX-06..08) | P0 | P5-006 | Request closes when the last intervention is validated; client notified | Integration tests + e2e |
| [x] | P5-008 | Request timeline and elevator maintenance history, admin and client views (MHI-01..05) | P0 | P5-007 | Client view has no internal fields | e2e |
| [x] | P5-009 | Maintenance contracts and scheduled inspections (Module H) | P1 | Phase 4 | Contract linked to customer and elevators | Integration tests. Done 2026-12-06: contracts (create, list, detail, end early) and visits planned under them, which run through the normal visit flow; `maintenance-contract.test.ts` (10), `maintenance-contracts.test.ts` (15), `scenario-h.spec.ts` (4 of 4, run alone). Not built: prices and automatic planning (Q-04), editing a contract (A-48) |
| [~] | P5-G | **Gate:** Scenarios E, F, G and the full chain D→G pass | P0 | all above | – | `tests/e2e/e-…`, `f-…`, `g-…`, `chain-…` |

---

## Phase 6 — Business management

| Status | ID | Task | Pri | Depends on | Acceptance criteria | Verification |
|---|---|---|---|---|---|---|
| [~] | P6-001 | Suppliers (Module F) | P0 | Phase 1 | Create, edit, list | Integration tests **2026-12-06:** Implemented, not tested: Inventory, Suppliers tab. |
| [~] | P6-002 | Inventory catalogue, locations, stock movements (no direct quantity edits) | P0 | P6-001 | Quantity always equals the sum of movements | Integration tests **2026-12-06:** Implemented, not tested: items, places and append-only movements; the quantity is the sum of the movements (A-62). **2026-12-06, second round:** The stock list now reads `stock_levels`, kept by a database trigger; checked in a rolled-back transaction (level equals the sum of the movements). |
| [~] | P6-003 | Purchase records and stock alerts | P1 | P6-002 | Low-stock alert on the dashboard | Integration tests **2026-12-06:** Implemented, not tested: purchases put stock in; low-stock panel on the dashboard. |
| [~] | P6-004 | Material allocation to projects; parts used in interventions linked to stock | P1 | P6-002, P5-006 | Consumption history per project and elevator | Integration tests **2026-12-06:** Implemented, not tested: stock taken out for a project or a maintenance visit; Materials on the project and elevator pages. |
| [~] | P6-005 | Customer invoices and payments, outstanding balances (Module G) | P0 | P2-003 | Exact decimals; TND default; totals reconcile | Unit + integration tests on calculations **2026-12-06:** Implemented, not tested: invoices, payments, what is still owed; exact arithmetic in `src/domain/money.ts` (A-63). |
| [~] | P6-006 | Supplier invoices, project and operational expenses | P1 | P6-001 | Expenses attributed to projects | Integration tests **2026-12-06:** Implemented, not tested: expenses with supplier, invoice number and project. |
| [~] | P6-007 | Project profitability and financial reports | P1 | P6-005, P6-006 | Figures match the transactions | Integration tests **2026-12-06:** Implemented, not tested: Finance, By project; Finance tab on the project (A-64). |
| [~] | P6-008 | Finance role isolation (RBAC-08) | P0 | P6-005 | Non-finance roles denied; finance denied technical administration | Authorization suite **2026-12-06:** Implemented, not tested: reads need `finance.view`, writes `finance.manage` (Super Admin and Finance by default); not yet in an authorization suite. |
| [~] | P6-009 | Handover and after-sales workflow for completed projects | P1 | Phase 3 | Available only for completed projects | Integration tests **2026-12-06:** Implemented, not tested: Handover tab on a completed project, with after-sales notes (A-65). |
| [!] | P6-010 | Invoice numbering, taxes and legal layout | P0 | Q-03 in `ASSUMPTIONS.md` | Matches the company's rules | Blocked: needs the company's answer **2026-12-06:** Still blocked. Provisional numbering and tax typed per line are in place (A-63). |

---

## Phase 7 — Advanced capabilities

| Status | ID | Task | Pri | Depends on | Acceptance criteria | Verification |
|---|---|---|---|---|---|---|
| [~] | P7-001 | Email delivery of notifications; per-user preferences (NTF-05) | P1 | Phase 5 | Workflows unchanged | Integration tests **2026-12-06, second round:** Implemented, not tested: each notification is queued as an email (`email_outbox`) and sent every minute once `SMTP_URL` and `MAIL_FROM` are set; each person switches it off on the Notifications page (A-70). Never sent through a real mail server. |
| [~] | P7-002 | Reports and analytics; exportable reports (Module I) | P1 | Phase 6 | Export matches on-screen figures | Integration tests **2026-12-06:** Implemented, not tested: Reports page with CSV files of six lists (A-68). |
| [~] | P7-003 | Audit log viewer | P1 | P1-011 | Filter by entity and actor | e2e **2026-12-06:** Implemented, not tested: `/admin/audit`, filters by kind of record and by person, older entries by page. |
| [ ] | P7-004 | Row-level security on client-reachable tables | P1 | Phase 4 | Isolation holds with application filters removed | RLS tests **2026-12-06, second round:** Not started on purpose: the local database user is a superuser, which row-level security does not apply to, so a policy cannot be checked here (`ARCHITECTURE.md` §14). |
| [~] | P7-005 | S3-compatible file storage driver | P1 | P1-013 | Same tests pass on both drivers | `files.test.ts` on both **2026-12-06, second round:** Implemented, not tested: `S3FileStorage` in `src/modules/files/storage.ts`, chosen by `STORAGE_DRIVER=s3`. Never run against a bucket. |
| [~] | P7-006 | Production hardening: backups and restore rehearsal, security headers, rate limits, monitoring | P0 | all | Checklist in `ARCHITECTURE.md` §10 verified | Rehearsal record **2026-12-06:** Security headers added in `next.config.ts`, not checked in a browser. Backups, restore rehearsal, rate limits and monitoring are open. **2026-12-06, second round:** Backup and restore rehearsed on the development database with `pnpm db:restore-check` (60 tables, 182 rows, identical). Server errors are written as JSON lines. Sign-in already locks an account after repeated failures. Open: a backup schedule on the real server, a copy of the uploaded files, rate limits per address, an alarm on the error lines. **Deployed 2026-12-06** on Railway (`ARCHITECTURE.md` §15): migrations and seed run at every start; the live site answers `/api/health` ok. Rate limit per address on sign-in and on invitation and reset links (`src/server/rate-limit.ts`, per copy). |
| [~] | P7-007 | Performance pass on lists; accessibility and phone polish | P1 | all | Lists paginated; keyboard and screen-reader checks | Manual checks + e2e. Done 2026-12-06 (D-020): one statement per read, 7 indexes, session in one statement, files revalidated, screens re-read only what concerns them, `/api/health`; guarded by `query-budget.test.ts` and `index-coverage.test.ts`. Open: pagination, load test, accessibility and phone checks |
| [ ] | P7-G | **Gate:** full regression green; restore rehearsed | P0 | all | – | All suites |


## UX/UI improvement tasks

| Status | ID | Task | Pri |
|---|---|---|---|
| [x] | UX-001 | Audit docs/UX_AUDIT.md | P0 |
| [x] | UX-002 | Rebrand to Sky Tech Lifts | P0 |
| [~] | UX-003 | Phone pass (sticky primary action 360px) | P1 |
| [~] | UX-004 | Relative dates | P2 |
| [~] | UX-005 | Next-step strips on record pages | P2 |

