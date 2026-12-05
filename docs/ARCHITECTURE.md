# Architecture

> **Document status (2026-12-05):** Covers specification sections 12–23.
> The technology stack is **[ASSUMED]** because sections 1–11 were not available. The workflow, access-control and data rules below do not depend on the stack.

## 1. System shape

One web application, one PostgreSQL database, one private file bucket.

```
Browser (desktop / phone)
   │
   ▼
┌──────────────────────────────────────────────────────────┐
│ Web application (TypeScript)                              │
│                                                           │
│  /admin   /field   /portal        ← three UI areas        │
│     │        │        │                                   │
│     ▼        ▼        ▼                                   │
│  Server entry points (actions / route handlers)           │
│     │  1. authenticate session                            │
│     │  2. validate input (schema)                         │
│     ▼                                                     │
│  Policy layer        can(ctx, permission, resource)       │
│     ▼                                                     │
│  Workflow services   one state transition = one DB tx     │
│     ▼                                                     │
│  Scoped repositories every query carries the scope filter │
└─────┬───────────────────────────────┬────────────────────┘
      ▼                               ▼
  PostgreSQL                    Private object storage
  (business data, history,      (photos, documents;
   notifications, audit)         signed URLs only)
```

A modular monolith is the right size: three experiences share the same records and the same transactions, and there is one team. Nothing here needs separate services.

## 2. Technology [ASSUMED]

| Concern | Choice | Reason |
|---|---|---|
| Application | Next.js (App Router), TypeScript | One codebase for three responsive UIs and the server |
| Database | PostgreSQL | Transactions, partial unique indexes, triggers for append-only tables, row-level security available |
| Data access | Prisma + hand-written SQL migrations where needed (triggers, partial indexes, views) | Typed queries; raw SQL for what the ORM cannot express |
| Validation | Zod | Same schema on form and server |
| Authentication | Database-backed sessions in httpOnly cookies | Deactivation must revoke access immediately (CHF-07) |
| File storage | S3-compatible bucket; MinIO in local development | Private by default, signed URLs |
| Background work | A scheduled job runner (deadline and overdue notifications) | Only two jobs in v1 |
| Tests | Vitest, Playwright | See `TESTING_STRATEGY.md` |

Versions are pinned at Phase 1 scaffolding and checked against current documentation at that point.

## 3. Code layout

```
src/
  app/
    (auth)/login, invite/[token], reset/[token]
    admin/        projects, tasks, chiefs, clients, completions,
                  maintenance, elevators, settings
    field/        dashboard, projects, tasks, interventions
    portal/       dashboard, buildings, elevators, requests
    api/files/[id]            authorized file download
  server/
    auth/         session.ts, password.ts, tokens.ts
    policy/       permissions.ts, can.ts, scopes.ts
    services/     accounts, projects, tasks, completions,
                  maintenance-requests, interventions,
                  notifications, files, references, audit
    repositories/ one per aggregate; every function takes AccessContext
    jobs/         task-deadlines.ts
  domain/         state machines (pure functions), enums, schemas
  ui/             shared components
prisma/           schema.prisma, migrations/
tests/            unit/, integration/, e2e/
```

Rules:

- UI code never imports a repository. It calls a service.
- A service never returns records the caller's scope excludes.
- State machines in `domain/` are pure functions (`next(state, action, context) → state | error`) so they are unit-tested without a database.

## 4. Access control

### 4.1 Model

Two independent checks on every request:

1. **Permission** — is this role allowed to perform this action at all? (`task.approve`)
2. **Scope** — is this particular record inside the data this user may touch? (assigned project, own customer)

Both are evaluated on the server. A record outside the caller's scope is reported as **not found**, never as "forbidden", so existence is not leaked.

```
AccessContext = {
  userId, userType: 'internal' | 'client',
  permissions: Set<PermissionKey>,
  customerId?,            // client users
  buildingIds?: 'all' | Id[]   // client users
}
```

### 4.2 Scope rules

| Data | Who sees it |
|---|---|
| Projects, their tasks, elevators, files | Holders of `project.view_all`; otherwise users with an **active** row in `project_assignments` for that project |
| Tasks | As for the project, and the assignee |
| Completion submissions | As for the project |
| Maintenance interventions | Holders of `maintenance.view_all`; otherwise the user with the **active** `maintenance_assignments` row |
| Maintenance requests | Holders of `maintenance.view_all`; an assigned chief sees the request behind their intervention; a client sees requests of their own customer within their authorized buildings |
| Customers, buildings, elevators (portal) | Client: own customer, authorized buildings only |
| Employee records | Holders of `account.manage_employees`; each user sees their own profile |
| Financial data | Holders of `finance.*` permissions only |
| Internal notes, review comments, technical findings | Never visible to client users |

Scope filters are part of the SQL `WHERE` clause built by the repository. Results are never fetched first and filtered afterwards.

**Defense in depth (Phase 7):** PostgreSQL row-level security on the client-reachable tables (`customers`, `buildings`, `elevators`, `maintenance_*`), keyed on a per-transaction setting that carries the customer id.

### 4.3 Separation of duties

Enforced in the service and by a database trigger on each review table:

- Task reviewer ≠ task assignee (TSK-08)
- Completion reviewer ≠ completion submitter (CMP-16)
- Report reviewer ≠ report submitter (MEX-10)

### 4.4 Default permission matrix

Configurable per role (`role_permissions`). Defaults:

| Capability | Super Admin | Admin | Project Manager | Project Chief | Technician | Client | Finance |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Configure roles, permissions, global settings | ✔ | – | – | – | – | – | – |
| Create / manage admin accounts | ✔ | – | – | – | – | – | – |
| Create / manage employee accounts (chiefs, technicians) | ✔ | ✔ | – | – | – | – | – |
| Create / manage client accounts | ✔ | ✔ | – | – | – | – | – |
| View all projects | ✔ | ✔ | – | – | – | – | – |
| View assigned projects | ✔ | ✔ | ✔ | ✔ | ✔ | – | – |
| Create projects, assign chiefs | ✔ | ✔ | – | – | – | – | – |
| Manage assignments on own projects | ✔ | ✔ | ✔ | – | – | – | – |
| Delete (archive) projects | ✔ | ✔ | – | – | – | – | – |
| Create / assign tasks | ✔ | ✔ | ✔ (own projects) | – | – | – | – |
| Execute assigned tasks, notes, photos | ✔ | ✔ | ✔ | ✔ | ✔ | – | – |
| Approve / reject tasks | ✔ | ✔ | ✔ (own projects) | – | – | – | – |
| Submit final completion | – | – | – | ✔ | – | – | – |
| Review final completion | ✔ | ✔ | – | – | – | – | – |
| Configure evidence categories | ✔ | ✔ | – | – | – | – | – |
| Submit maintenance request | ✔ (on behalf) | ✔ (on behalf) | – | – | – | ✔ | – |
| Review maintenance requests, confirm dates, assign | ✔ | ✔ | – | – | – | – | – |
| Execute assigned interventions, submit reports | – | – | – | ✔ | ✔ | – | – |
| Validate intervention reports | ✔ | ✔ | – | – | – | – | – |
| View all maintenance history | ✔ | ✔ | – | – | – | – | – |
| View own company's buildings, elevators, history | – | – | – | – | – | ✔ | – |
| Financial modules | ✔ | – | – | – | – | – | ✔ |

Notes:

- Admin has no automatic access to finance and Finance has none to technical administration (RBAC-08). Either can be granted explicitly.
- A user can hold several roles; effective permissions are the union.

### 4.5 Permission keys (catalogue)

```
system.settings.manage      role.manage
account.manage_admins       account.manage_employees     account.manage_clients
project.view_all            project.create               project.archive
project.assign              project.assign_own
task.manage                 task.manage_own_projects     task.execute
task.review                 task.review_own_projects
completion.submit           completion.review            completion.configure_categories
maintenance.request.submit  maintenance.request.submit_on_behalf
maintenance.request.review  maintenance.schedule         maintenance.assign
maintenance.execute         maintenance.report.review    maintenance.view_all
portal.access               finance.view                 finance.manage
audit.view
```

## 5. Workflows and state machines

Every transition below is one database transaction that writes, together:

1. the state change,
2. the history / event row,
3. the audit record,
4. the notifications.

If any part fails, nothing is written.

### 5.1 Accounts

```
create (password) ──► active (must_change_password = true)
create (invite)   ──► invited ──accept invite──► active
active ──deactivate──► deactivated ──activate──► active
```

- Initial password: admin-set, forced change at first login.
- Invitation and reset tokens: random, stored hashed, single use, expiring.
- Deactivation revokes all sessions in the same transaction.
- "Reset credentials" issues a reset token or a new temporary password and revokes sessions.

### 5.2 Project assignment

`project_assignments` rows are never edited to change the person. Reassignment ends the current row (`ended_at`, reason) and creates a new one. Open tasks on that project assigned to the previous chief are listed for the admin to reassign in the same screen; each reassignment is a `task_status_history` row.

### 5.3 Task

```
            assign                start
  todo ───────────► assigned ───────────► in_progress ◄──────────┐
                        ▲                  │   ▲   │             │ resume
                        │ reassign         │   │   │ block       │
                        │ (any open state) │   │   ▼             │
                                           │   └─ blocked        │
                         complete          │   unblock           │
          ┌────────────────────────────────┤                     │
          │ requires_approval = false      │ requires_approval   │
          ▼                                ▼                     │
      completed ◄────approve──── pending_approval ──reject──► rejected
```

| Action | From → To | Who | Required |
|---|---|---|---|
| create | – → `todo` / `assigned` | `task.manage*` | title, project |
| assign / reassign | open state → `assigned` | `task.manage*` | assignee |
| start | `assigned` → `in_progress` | assignee | – |
| progress | `in_progress` (no change) | assignee | percentage 0–99 and/or note |
| block | `in_progress` → `blocked` | assignee or manager | reason |
| unblock | `blocked` → `in_progress` | assignee or manager | – |
| complete | `in_progress` → `pending_approval` or `completed` | assignee | – |
| approve | `pending_approval` → `completed` | `task.review*`, not the assignee | – |
| reject | `pending_approval` → `rejected` | `task.review*`, not the assignee | reason |
| resume | `rejected` → `in_progress` | assignee | – |

`completion_pct` becomes 100 only on `completed`. Overdue is derived (`due_date < today` and status not `completed`); it is not a stored status.

### 5.4 Final project completion

```
Project:   in_progress ──submit──► pending_final_approval ──approve──► completed
                ▲                          │
                └── reject / request photos / request corrections ─┘

Submission (immutable once created):
           pending_review ──► approved
                          ──► rejected
                          ──► more_photos_requested
                          ──► corrections_requested
```

**Submit** (chief, `completion.submit`, active chief assignment on the project):

- Preconditions checked on the server:
  - project is `in_progress`;
  - no other submission is `pending_review` (also a partial unique index);
  - every task with `required_for_completion = true` is `completed`;
  - every active required evidence category has ≥ 1 photo (per elevator when the category is flagged `per_elevator`);
  - `work_confirmed` is true.
- Writes: submission row (with a snapshot of the required categories at that moment), photo and document rows, project status → `pending_final_approval`, notifications to holders of `completion.review`.

**Review** (admin, `completion.review`, not the submitter):

- `approved` → project `completed`, `completed_at` set; every elevator of the project `in_installation` → `installed`; chief notified. The project is now eligible for handover and after-sales (derived from `status = completed`; no separate flag).
- any other decision → reason mandatory; project returns to `in_progress`; chief notified with the reason.

**Resubmit:** a new submission (`submission_no + 1`), pre-filled from the previous one. Photos can be carried over by referencing the same stored file. Earlier submissions and their reviews are never changed.

### 5.5 Maintenance request and intervention

Two records, two lifecycles, no duplicated status:

- **Request** owns the *decision*: is this accepted?
- **Intervention** owns the *execution*: when, who, what was done?

```
Request:
  pending_admin_review ──approve──► approved ──(last intervention validated)──► closed
        │   ▲                          
        │   └── client replies ── info_requested
        ├──reject (reason)──► rejected
        └──cancel──► cancelled

Intervention (created when the appointment is confirmed):
  scheduled ──assign──► assigned ──start──► in_progress ──submit report──►
  pending_admin_validation ──approve──► completed
            │
            └──reject / request info──► correction_requested ──resubmit──► pending_admin_validation
```

| Admin action | Effect |
|---|---|
| Approve request | request → `approved`; client notified |
| Reject request | request → `rejected` with reason; client notified with the explanation |
| Request information | request → `info_requested`; client notified; a client reply returns it to `pending_admin_review` |
| Propose another date | `maintenance_schedule_changes` row (`proposed`); client notified |
| Confirm appointment | creates the intervention (`scheduled`) with the confirmed date and time; schedule change row (`confirmed`); client notified |
| Reschedule | updates the intervention date; schedule change row (`rescheduled`, old → new, reason); client and chief notified |
| Assign chief | `maintenance_assignments` row; intervention → `assigned`; chief notified. If no appointment is confirmed yet, the assignment form confirms it in the same transaction |
| Reassign | ends the current assignment row, creates a new one; both chiefs notified |
| Add internal note | message with `visibility = internal` |

| Chief action | Effect |
|---|---|
| Confirm start | intervention → `in_progress`, `started_at` set |
| Record work | edits the draft report, parts, photos |
| Submit report | report version frozen (`pending_validation`); intervention → `pending_admin_validation`, `ended_at` set; admins notified |

| Validation decision | Effect |
|---|---|
| Approve | report `approved`; intervention `completed`; request `closed` if it has no other open intervention; client notified "maintenance completed"; the intervention now appears in the elevator's history |
| Reject / request information | reason mandatory; intervention → `correction_requested`; chief notified; the chief submits a new report version |
| Approve with follow-up | as approve, plus a new intervention with `parent_intervention_id` set; the request stays open until that one is validated |

**The two dates:** `maintenance_requests.preferred_date` is what the client asked for and never changes. `maintenance_interventions.scheduled_date` is the confirmed appointment. Its full history is in `maintenance_schedule_changes`.

**What the client sees** is computed from both records:

| Internal state | Shown to client |
|---|---|
| request `pending_admin_review` | Pending review |
| request `info_requested` | More information needed |
| request `rejected` | Rejected — with the reason |
| request `approved`, no intervention | Approved — awaiting appointment |
| intervention `scheduled` / `assigned` | Appointment confirmed — date |
| intervention `in_progress` / `pending_admin_validation` / `correction_requested` | In progress |
| request `closed` | Completed |

The internal validation loop is not exposed to clients.

### 5.6 Maintenance history

- **Per request:** the ordered `maintenance_events` stream plus the linked records (attachments, schedule changes, assignments, report versions, reviews, photos, parts).
- **Per elevator:** a database view over validated interventions and their approved reports. It is not a separate table, so it cannot drift.
- **Client view:** the same view filtered by customer and restricted to client-safe fields: date, category, work performed, recommendations, parts replaced, photos flagged client-visible.

## 6. Files

- One `files` table holds metadata. Link tables attach a file to a task, a completion submission, a maintenance request or an intervention.
- The bucket is private. No object has a public URL.
- **Upload:** the server checks permission on the target record, validates size and type (by content, not only by extension), stores under a random key, records uploader, time, size, checksum and image dimensions.
- **Download:** `GET /api/files/{id}` resolves which record the file is attached to, runs the same permission and scope check as for that record, then redirects to a signed URL valid for a few minutes.
- Files referenced by a submitted completion, report or request are never deleted.
- Phones: images are resized in the browser before upload to keep uploads workable on slow connections; the stored original is the resized image plus captured-at time when available.

## 7. Notifications

- `notifications.create(recipients, type, entity, link)` is called inside the workflow transaction, so a notification exists if and only if the event happened.
- Recipients are resolved by permission ("all users holding `completion.review`") or by relation (assignee, submitter, client users of the customer with access to the building).
- The link always points to a page inside the recipient's own area (`/admin/...`, `/field/...`, `/portal/...`).
- Text shown to clients is built from client-safe fields only.
- Time-based notifications (deadline approaching, overdue) come from a daily job. A uniqueness key per task and day prevents duplicates.
- External delivery (email, SMS) is an extension: a delivery worker reads new notification rows. Workflows do not change.

Notification types:

```
admin:  maintenance_request.created     completion.submitted
        task.awaiting_approval          maintenance_report.awaiting_validation
        task.overdue
chief:  project.assigned                task.assigned
        task.deadline_approaching       intervention.assigned
        completion.returned             maintenance_report.correction_requested
        task.rejected                   intervention.rescheduled
client: maintenance_request.received    maintenance_request.approved
        appointment.confirmed           appointment.rescheduled
        maintenance_request.rejected    maintenance.completed
        maintenance_request.info_requested
```

## 8. Audit and traceability

Three layers, each with one job:

| Layer | Content | Example |
|---|---|---|
| Domain history tables | Business-meaningful steps, shown in the UI | `task_status_history`, `project_completion_reviews`, `maintenance_events` |
| `audit_log` | Every state-changing call: actor, action, entity, before/after | "Admin X changed employee Y's phone" |
| Timestamps and actor columns | Who created / uploaded a row | `files.uploaded_by` |

Append-only tables have `UPDATE` and `DELETE` blocked by trigger, and the application's database role has no such privilege on them.

## 9. References

Human-readable references are generated inside the creating transaction from a locked counter row:

| Entity | Format |
|---|---|
| Project | `PRJ-2026-0001` |
| Task | `TSK-2026-00001` |
| Maintenance request | `MR-2026-00001` |
| Intervention | `INT-2026-00001` |

## 10. Security checklist

- Session cookie: httpOnly, secure, same-site; server-side session table; revocation on deactivation and credential reset.
- Passwords hashed with a memory-hard algorithm; login attempts rate limited per account and per address.
- Every mutation validates input with a schema and re-checks permission and scope on the server.
- Identifiers in URLs are never trusted: each lookup goes through a scoped repository.
- Uploads: size cap, content-type allowlist (images, PDF), random storage keys.
- Client-facing responses are built from explicit field lists, so internal columns cannot leak by default.
- Role and permission changes, account changes and all approvals are in `audit_log`.

## 11. Decisions that refine the specification

| Specification item | Decision | Why |
|---|---|---|
| `project_assignments` and `user_project_assignments` both listed | One table: `project_assignments` | Same fact; two tables would be two sources of truth |
| `maintenance_history` as an entity | A view over validated interventions | Avoids a copy that can drift |
| `maintenance_request_status_history` | `maintenance_events`, covering request and intervention steps | One ordered, append-only stream per request |
| Request status vs intervention status | Request = decision, intervention = execution; client status is computed | No duplicated status to keep in sync |
| Confirmed appointment date | Stored on the intervention only | Distinct from `preferred_date` by construction |
| Rejected completion | Submission is immutable; resubmission is a new row | All historical submissions stay accessible |
| Project "eligible for handover" | Derived from `status = completed` | No extra flag |
| Notifications listed under Phase 7 | In-app notifications built in Phase 1 | Scenario B (Phase 2) already requires them |
