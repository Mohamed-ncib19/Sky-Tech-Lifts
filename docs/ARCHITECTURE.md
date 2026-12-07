# Architecture

> **Status (2026-12-05):** Specification sections 1–23 integrated. §2, §3, §6 and §12 describe what is implemented; the workflows in §5 for Phases 2–5 are the design to build.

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

## 2. Technology (decision D-001)

| Concern | Choice | Reason |
|---|---|---|
| Application | Next.js 16.5 (App Router), React 19, TypeScript | One codebase for three responsive UIs and the server |
| Database | PostgreSQL 16 | Transactions, partial unique indexes, triggers for append-only tables, row-level security available |
| Data access | Prisma 7.10 with the `pg` driver adapter; hand-written SQL in migrations for checks, triggers, views | Typed queries; raw SQL for what the ORM cannot express |
| Validation | Zod 4 | Same schema on form and server |
| Authentication | Own implementation: scrypt password hashes, database-backed sessions in httpOnly cookies | Deactivation must revoke access immediately (D-003) |
| File storage | `FileStorage` interface; local private directory now, S3-compatible driver for hosting | No Docker on the development machine (D-006) |
| Styling | Tailwind CSS 4, IBM Plex Sans, tokens in `src/app/globals.css` | Specification §6 (D-010) |
| Background work | A scheduled job runner (deadline and overdue notifications), added in Phase 2 | Only two jobs in v1 |
| Tests | Vitest 5, Playwright 1.65 (Microsoft Edge) | See `TESTING_STRATEGY.md` |
| Development database | Private PostgreSQL cluster in `.pgdata`, port 5433 (`scripts/db.mjs`) | D-008 |

## 3. Code layout (decision D-015)

One application built from independent modules. A module is a folder that owns its tables and is used only through its `index.ts`.

```
src/
  app/            screens and server actions only; no business rules, no queries
    (auth)/       login, change-password, invite/[token], reset/[token]
    admin/        dashboard, projects, customers, employees, notifications
    field/        today (later: projects, tasks, interventions)
    portal/       overview (later: buildings, elevators, requests)
    api/files/[id]            access-checked file download
  modules/
    registry.ts   the map: purpose, tables and allowed dependencies of each module
    identity/     accounts, roles and permissions, sign-in, sessions, profiles,
                  client users and their buildings   → customers
                  (index.ts; session.ts is the web entry: cookies and redirects)
    notifications/  → identity
    files/        private storage, guarded downloads
    customers/    customers and buildings; the client's building scope
    projects/     projects, stages, elevators, team  → customers, identity, notifications
    tasks/        tasks, notes, photos, history      → projects, identity, notifications, files
    completions/  evidence categories, final         → projects, tasks, identity,
                  submissions, photos, reviews         notifications, files
    maintenance/  client requests, attachments,      → customers, identity,
                  messages, events; visits,            notifications, files
                  assignments, schedule history
    dashboard/    owns no table; composes figures    → projects, identity, tasks,
                                                       completions, maintenance
  server/         shared kernel, knows no module:
                  db.ts, errors.ts, policy/can.ts, audit.ts, references.ts, validation.ts
  domain/         permissions.ts, areas.ts (later: state machines as pure functions)
  ui/             shell, design-system bridge, form fields, shared components
  themes/elev/    Astryx theme (decision D-016)
  generated/      Prisma client (not committed)
prisma/           schema.prisma, migrations/, seed.ts
tests/            unit/, integration/, e2e/, helpers/
scripts/          db.mjs, e2e-seed.ts
```

Module rules, enforced by `tests/unit/module-boundaries.test.ts` and by ESLint:

| Rule | Why |
|---|---|
| Outside code imports `@/modules/<name>` (or a declared entry such as `@/modules/identity/session`), never a file inside | The index is the contract; everything behind it can change freely |
| A module calls only the modules listed in its `dependsOn`; no circles | Dependencies stay visible and one-directional |
| A module queries only the tables it owns; every table has exactly one owner | Data has one place where its rules live |
| The kernel imports no module; screens never query the database | Business rules cannot leak upward or downward |

Planned modules, one per feature area as it is built: `portal`, `maintenance`, `inventory`, `finance`, `documents`, `reports`.

How one operation spans modules without losing atomicity: the caller opens the transaction and passes it (`createProject` calls `createCustomerIn(tx, …)` and `createBuildingIn(tx, …)` from `customers`), so everything is saved together or not at all.

Further rules:

- A service never returns records the caller's scope excludes.
- Every page and every server action calls `requireArea()` itself; a layout check alone is not a control.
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
customer.manage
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
Project:   active ──submit──► pending_final_approval ──approve──► completed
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
  - project is `active`;
  - no other submission is `pending_review` (also a partial unique index);
  - every task with `required_for_completion = true` is `completed`;
  - every active required evidence category has ≥ 1 photo (per elevator when the category is flagged `per_elevator`);
  - `work_confirmed` is true.
- Writes: submission row (with a snapshot of the required categories at that moment), photo and document rows, project status → `pending_final_approval`, notifications to holders of `completion.review`.

**Review** (admin, `completion.review`, not the submitter):

- `approved` → project `completed`, `completed_at` set; every elevator of the project `installation_in_progress` → `operational`; chief notified. The project is now eligible for handover and after-sales (derived from `status = completed`; no separate flag).
- any other decision → reason mandatory; project returns to `active`; chief notified with the reason.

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

- One `files` table holds metadata. Link tables attach a file to a task, a completion submission, a maintenance request, an intervention or a document record.
- Content is stored through the `FileStorage` interface under a random key. The local driver writes to a private directory outside the web root. Nothing has a public URL.
- **Upload:** the service checks size (15 MB), decides the type from the first bytes of the content (JPEG, PNG, WebP, PDF; the file name is never trusted), and records uploader, time, size and checksum.
- **Download:** `GET /api/files/{id}` requires a session, runs the access rules registered by the modules (access to a file derives from access to the record it is attached to), then streams the content with `nosniff` and `no-store` headers. Without access the answer is 404. With the S3-compatible driver the same route answers with a short-lived signed URL instead.
- Files referenced by a submitted completion, report or request are never deleted.
- Phones: images are resized in the browser before upload (Phase 2) to keep uploads workable on slow connections.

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

## 11. Interface structure (specification §6, decisions D-016 and D-018)

- **Design system:** Astryx components with the project theme `src/themes/elev` (navy rail, blue accent, light grey background, subtle borders). Page code uses components and theme tokens only.
- **Shell (`AppFrame`):** navy navigation rail with icons and a top bar with the live indicator, notifications and the account menu (change password, sign out). On a phone the rail becomes a drawer in the administration, and a bar at the bottom of the screen in the field area (Today, Projects, Alerts).
- **Sidebar order for the administration area:** Dashboard, Projects, Elevators, Clients & Buildings, Employees, Inventory, Suppliers, Finance, Maintenance, Documents, Reports, Settings. An entry appears when its module exists and the user holds a permission for it.
- **Page (`Page`):** breadcrumbs, title, main actions. Header search arrives with the first searchable module (projects).
- **Dashboard:** "Needs you" first (`getAttention`: what waits for a decision the viewer may take), then KPI cards and the projects under way. Every number comes from the modules, so it comes from the database and respects the viewer's permissions.
- **Field home:** "Next up" (the one task to open first), then the rest of the person's work in the order to do it (`src/domain/task-order.ts`).
- **One main action per screen; forms on demand:** see D-018. `ActionDialog` opens a form in a dialog, or in a bottom sheet on a phone; a project page shows one part at a time (`?tab=`).
- **Forms:** one form per job. "New project" takes the customer, the building and the number of elevators in the same step; an empty screen says what to do next and offers the button.
- **Status:** one wording and colour per status everywhere (`StatusBadge`): green healthy or done, orange waiting, red problem.

## 12. Rendering, caching and live updates

The framework's Cache Components and partial prefetching are disabled (decision D-007). Every route renders per request, and the session is looked up in the database on each request. A deactivated account, a revoked session or a changed permission therefore takes effect immediately.

**Live updates (decision D-017).** Every signed-in page holds one streaming connection to `/api/live`. Each audited change and each notification is announced with `pg_notify` inside its own transaction (`src/server/live.ts`), so only committed changes are announced. The page answers an announcement by re-reading its data through the normal services (`router.refresh()`), which keeps every permission rule in one place; nothing confidential travels on the stream.

**Cost of a read (decision D-020).** A read with related rows is one SQL statement (`relationJoins`); the session, the person and their permissions are one statement per request. Two tests keep this true: `query-budget` (no read sends more statements when there is more data, none more than ten) and `index-coverage` (no read goes through a whole table for lack of an index). An announcement makes a screen re-read only when the kind of record that changed can appear on it (`src/domain/live-scope.ts`). Files are served with a validator: a browser that already has one is answered 304 after the access check.

**Several copies behind a load balancer (decision D-020).** Nothing is kept in memory between requests, so any copy can answer any request and no sticky sessions are needed. `/api/health` tells the load balancer whether a copy reaches the database. Required and not yet in place: shared file storage (P7-005) and one `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` for all copies. The proxy must pass `/api/live` through without buffering.

## 13. Decisions

All decisions, including the refinements of the specification's candidate entities, are recorded in `DECISIONS.md`.

## 14. Additions of 2026-12-06 (implemented, not covered by tests)

- **Scheduled work.** `src/instrumentation.ts` starts `src/jobs/daily.ts` once per server: first run after 30 seconds, then every hour. On in production, off elsewhere, `DAILY_JOBS=on|off` overrides. Each job takes a database advisory lock, so several servers behind a load balancer do not send a notice twice. There is no separate worker process yet.
- **New modules** (`src/modules/registry.ts`): `documents`, `inventory`, `finance`, `search`. The same rule holds: a module reads only its own tables; another module's data comes through that module's index or a relation.
- **Screens.** `/admin/inventory`, `/admin/finance` (with `/invoices/new` and `/invoices/[id]`), `/admin/settings/roles`, `/admin/audit`, `/admin/search`, `/admin/reports` (CSV at `/admin/reports/export/[name]`, which checks the session itself and answers "not found" without the right).
- **Headers.** `next.config.ts` sends `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy` and, in production, `Strict-Transport-Security`. No content security policy yet.
- **Links to files.** `src/app/providers.tsx` switches off prefetching for `/api/…` and export links, so a file is read only when it is opened.
- **Email.** `src/modules/notifications/email.ts`: a transactional outbox. The notification and its email row are written together; the job loop claims waiting rows with `FOR UPDATE SKIP LOCKED`, so several copies of the application never send the same message. Off until `SMTP_URL` and `MAIL_FROM` are set.
- **File storage.** `storageFromEnv` picks the directory or a private S3 bucket (`STORAGE_DRIVER=s3`). With several copies behind a load balancer the bucket is required: a directory is seen by one server only. Thumbnails live under `t/<key>` in the same storage.
- **Stock levels.** `stock_levels` is written only by the trigger `stock_movements_apply_level`; the application reads it and never writes it.
- **Backups.** `scripts/backup.mjs` (`pnpm db:backup`, `pnpm db:restore-check`). Rehearsed on the development database on 2026-12-06: 60 tables, 182 rows, identical after restore. The uploaded files are not in the dump.
- **Errors.** `onRequestError` writes one JSON line per server error to the error output.
- **Not done: row-level security (P7-004).** The local database user is a superuser, and PostgreSQL does not apply row-level security to superusers, so a policy cannot be checked here. It needs a second, ordinary database role, the customer set on every portal transaction, and tests that remove the application filters.

## 15. Deployment on Railway (2026-12-06)

- Project `elev-comp`, environment `production`. The application runs in the service **`web`** (`https://web-production-92c5a602.up.railway.app`), the database in **`Postgres`** (PostgreSQL 18, private address `postgres.railway.internal`, not reachable from outside). The service `elev-app` is empty and unused.
- Deploy from the working folder: `railway up -s web`. Always name the service: an upload without it went to the `Postgres` service once and replaced the database image with the application (repaired with `railway redeploy -s Postgres --from-source`).
- Railway does not read `railway.json` for this service. The start command is the variable `RAILPACK_START_CMD` = `pnpm exec prisma migrate deploy && pnpm db:seed && pnpm start`: every start applies new migrations and adds new permissions, then serves.
- Uploaded files are kept on the volume `web-volume` mounted at `/data` (`STORAGE_DIR=/data/storage`). One copy of the application only: a second copy needs S3 storage (`STORAGE_DRIVER=s3`).
- Variables on `web`: `DATABASE_URL` (from `Postgres`), `APP_URL`, `STORAGE_DIR`, `DATABASE_POOL_MAX=8`, `SEED_ADMIN_*` (first Super Admin, created once; the password must be changed at first sign-in). Email stays off until `SMTP_URL` and `MAIL_FROM` are set.
- Not set yet: the health check path (`/api/health`, in the service settings), a database backup schedule.
