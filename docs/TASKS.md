# Tasks

> **Document status (2026-12-05):** Work items for specification sections 12–23.
> Nothing is implemented yet. Phase 6 items are placeholders until sections 1–11 are available.

Legend: `[ ]` to do · `[~]` in progress · `[x]` done.
Each item names the requirement IDs it satisfies (`REQUIREMENTS.md`).
A phase is finished when its **gate** item is checked.

---

## Phase 0 — Before any code

- [ ] **P0-01** Obtain specification sections 1–11 and reconcile every **[ASSUMED]** item in the seven documents
- [ ] **P0-02** Confirm the technology stack (`ARCHITECTURE.md` §2)
- [ ] **P0-03** Answer the open questions in `REQUIREMENTS.md`

## Phase 1 — Foundation

### Setup
- [ ] **P1-01** Scaffold the application, TypeScript, linting, formatting
- [ ] **P1-02** Local PostgreSQL and object storage via Docker Compose
- [ ] **P1-03** Migration tooling; test database setup; CI running unit and integration tests

### Authentication (BASE-09, CHF-02, CHF-03, CHF-07, CHF-08, NFR-03)
- [ ] **P1-04** `users`, `sessions`, `account_tokens` migrations
- [ ] **P1-05** Password hashing, login, logout, session cookie
- [ ] **P1-06** Forced password change at first login
- [ ] **P1-07** Invitation link flow (create, accept, expire, single use)
- [ ] **P1-08** Credential reset (token and temporary password)
- [ ] **P1-09** Login rate limiting
- [ ] **P1-10** Deactivation revokes sessions in the same transaction

### Roles and permissions (RBAC-01..10, CHF-18)
- [ ] **P1-11** `roles`, `permissions`, `role_permissions`, `user_role_assignments` migrations
- [ ] **P1-12** Seed seven roles, permission catalogue, default matrix, first Super Admin
- [ ] **P1-13** `AccessContext` loader and `can()` policy function
- [ ] **P1-14** Scope builders: project scope, maintenance scope, customer scope
- [ ] **P1-15** Role and permission configuration screen (Super Admin)

### Cross-cutting
- [ ] **P1-16** `audit_log` table, writer, append-only trigger helper (NFR-04, NFR-06)
- [ ] **P1-17** `reference_counters` and reference generator
- [ ] **P1-18** `files` table, upload service with validation, private bucket (CMP-15, NFR-02)
- [ ] **P1-19** Authorized download endpoint issuing signed URLs
- [ ] **P1-20** `notifications` table, in-transaction create helper (NTF-01)
- [ ] **P1-21** Notification bell, list, mark read / unread, deep links
- [ ] **P1-22** Application shell: `/admin`, `/field`, `/portal`, role-based redirect, responsive layout

### User management
- [ ] **P1-23** `employee_profiles` migration
- [ ] **P1-24** Admin screens: user list, create, edit, activate / deactivate, reset, assign roles

### Gate
- [ ] **P1-G** Base authorization suite, session revocation test and file access test pass

---

## Phase 2 — Projects and people

### Customers, buildings, projects (BASE-01, BASE-02)
- [ ] **P2-01** `customers`, `buildings` migrations and admin screens
- [ ] **P2-02** `projects` migration, reference, status, admin screens
- [ ] **P2-03** Minimal `elevators` migration (reference, building, project, status)

### Project chiefs (CHF-01..10)
- [ ] **P2-04** Create chief account with profile (password or invitation)
- [ ] **P2-05** `project_assignments` migration with partial unique index
- [ ] **P2-06** Assign chief to projects; reassign with history and open-task handover list
- [ ] **P2-07** Chief work and performance history page

### Field dashboard (CHF-11..13)
- [ ] **P2-08** Dashboard: my projects; tasks pending / in progress / completed / overdue; upcoming deadlines; recent activity
- [ ] **P2-09** Project detail for chiefs (scoped; elevator specifications)

### Tasks (TSK-01..14)
- [ ] **P2-10** `tasks`, `task_comments`, `task_attachments`, `task_status_history` migrations and triggers
- [ ] **P2-11** Task state machine as pure functions, with unit tests
- [ ] **P2-12** Task service: create, assign, reassign, with history and notification
- [ ] **P2-13** Field: start, update progress, add note, upload photo, block / unblock, complete
- [ ] **P2-14** Review: approve, reject with reason; reviewer ≠ assignee guard
- [ ] **P2-15** Task detail with full timeline (history, comments, attachments)
- [ ] **P2-16** Admin global task views: by project, by chief, overdue, completed, blocked, upcoming
- [ ] **P2-17** Task completion statistics per project and per chief
- [ ] **P2-18** Daily job: deadline-approaching and overdue notifications with de-duplication (NTF-02, NTF-03)

### Gate
- [ ] **P2-G** Scenario A and Scenario B end-to-end tests pass

---

## Phase 3 — Elevator installation

- [ ] **P3-01** Full elevator profile and specifications (BASE-03)
- [ ] **P3-02** Project milestones and progress tracking (BASE-02)
- [ ] **P3-03** `completion_evidence_categories` migration, default seed, admin configuration screen (CMP-05)
- [ ] **P3-04** `project_completion_submissions`, `_photos`, `_documents`, `_reviews` migrations
- [ ] **P3-05** Database guards: one pending submission; frozen submission; reviewer ≠ submitter; completed status only through approval (CMP-01, CMP-16)
- [ ] **P3-06** Precondition checker: required tasks completed, required categories covered (CMP-06)
- [ ] **P3-07** Field "Submit Final Completion" form: multi-photo upload by category, documents, confirmation (CMP-02..04)
- [ ] **P3-08** Submission transaction: project → Pending Final Approval, notify reviewers (CMP-07)
- [ ] **P3-09** Admin review screen: gallery, report, task history, elevator records (CMP-08)
- [ ] **P3-10** Four decisions with mandatory reason on non-approval (CMP-09, CMP-10)
- [ ] **P3-11** Approval effects: project completed, elevator status updated (CMP-11)
- [ ] **P3-12** Return effects: project back to in progress, chief notified (CMP-12)
- [ ] **P3-13** Resubmission pre-filled from previous submission, photo carry-over
- [ ] **P3-14** Submission history on the project (CMP-13)
- [ ] **P3-G** Scenario C end-to-end test passes (approve path and reject → resubmit path)

---

## Phase 4 — Client portal

- [ ] **P4-01** `client_users`, `client_user_buildings` migrations (CLP-02, CLP-03)
- [ ] **P4-02** Admin: create and manage client accounts, link customer and buildings (CLP-01)
- [ ] **P4-03** Portal shell and mobile layout (CLP-06)
- [ ] **P4-04** Portal dashboard: buildings, elevators, appointments, active / pending / completed, recent history (CLP-07)
- [ ] **P4-05** Buildings and elevators, read-only and scoped (CLP-04)
- [ ] **P4-06** `maintenance_requests`, `_attachments`, `_messages`, `maintenance_events` migrations
- [ ] **P4-07** Request form: building → elevator → date → time → description → category → urgency → files (CLP-08, CLP-09)
- [ ] **P4-08** Submission transaction: reference, Pending Admin Review, event, admin notification (CLP-10, CLP-11)
- [ ] **P4-09** Confirmation screen with reference and requested date (CLP-12)
- [ ] **P4-10** Request list and detail with computed status (CLP-13)
- [ ] **P4-11** Minimal admin request list so new requests are visible
- [ ] **P4-G** Scenario D and the client isolation suite pass

---

## Phase 5 — Maintenance operations

### Admin review (MRQ-01..13)
- [ ] **P5-01** `maintenance_interventions`, `maintenance_assignments`, `maintenance_schedule_changes` migrations
- [ ] **P5-02** `v_maintenance_request_overview` view; request list with all filters
- [ ] **P5-03** Request detail: client, building, elevator, elevator history, previous requests, contracts, interventions
- [ ] **P5-04** Approve; reject with reason; request information; client reply returns to review
- [ ] **P5-05** Propose date; confirm appointment (creates intervention); reschedule with reason
- [ ] **P5-06** Internal notes (never client-visible)
- [ ] **P5-07** Assign and reassign chief with instructions, priority, notes; chief notification

### Execution (MEX-01..10)
- [ ] **P5-08** `maintenance_intervention_reports`, `_photos`, `maintenance_parts_used`, `maintenance_report_reviews` migrations and guards
- [ ] **P5-09** Intervention state machine as pure functions, with unit tests
- [ ] **P5-10** Field: my interventions on the dashboard and in the work list (CHF-12)
- [ ] **P5-11** Field intervention detail: original request, elevator data, previous history
- [ ] **P5-12** Start intervention; draft report; parts used; photos by phase; start and end time
- [ ] **P5-13** Submit report: freeze version, Pending Admin Validation, notify admins
- [ ] **P5-14** Admin validation: approve, reject, request information, approve with follow-up
- [ ] **P5-15** Approval effects: intervention completed, request closed, client notified
- [ ] **P5-16** Correction loop: new report version, earlier versions viewable
- [ ] **P5-17** Follow-up intervention linked to the original

### History (MHI-01..05)
- [ ] **P5-18** Request timeline from `maintenance_events` with linked records
- [ ] **P5-19** `v_elevator_maintenance_history` view; elevator profile history tab (admin)
- [ ] **P5-20** Client portal: history per elevator and company, client-safe fields only
- [ ] **P5-21** Client notifications across the flow (NTF-04)

### Gate
- [ ] **P5-G** Scenarios E, F, G pass; full chain D → E → F → G passes as one test

---

## Phase 6 — Business management [ASSUMED — confirm with sections 1–11]

- [ ] **P6-01** Suppliers
- [ ] **P6-02** Inventory items and stock movements
- [ ] **P6-03** Link `maintenance_parts_used` to inventory
- [ ] **P6-04** Invoices
- [ ] **P6-05** Payments
- [ ] **P6-06** Finance role screens and isolation tests (RBAC-08)
- [ ] **P6-07** Handover and after-sales workflow for completed projects (BASE-04)
- [ ] **P6-G** Gate defined after reconciliation with sections 1–11

---

## Phase 7 — Advanced capabilities

- [ ] **P7-01** Email delivery worker for notifications (NTF-05)
- [ ] **P7-02** Per-user notification preferences
- [ ] **P7-03** Reports: task statistics, chief performance, maintenance volumes, response times
- [ ] **P7-04** Audit viewer for admins
- [ ] **P7-05** Row-level security on client-reachable tables
- [ ] **P7-06** Backups and a rehearsed restore
- [ ] **P7-07** Security headers, rate limits on all mutation endpoints, upload scanning
- [ ] **P7-08** Error monitoring and structured logs
- [ ] **P7-09** List performance pass (indexes, pagination) with realistic data volume
- [ ] **P7-10** Accessibility and mobile polish
- [ ] **P7-G** Full regression green; security checklist verified

---

## Current state

| Phase | Status |
|---|---|
| 0 — Before any code | **Next.** Start with P0-01 |
| 1–7 | Not started |
