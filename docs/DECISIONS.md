# Decisions

Each entry: context, options, choice, reasoning, consequences. Decisions are not changed silently: a reversal gets a new entry that names the one it replaces.

---

## D-001 — Application stack: Next.js + TypeScript + PostgreSQL + Prisma

**Date:** 2026-12-05 · **Status:** accepted

**Context.** Specification §5 asks for one primary architecture, a modular monolith, PostgreSQL preferred. Candidates: (A) Laravel + Vue 3 + Inertia + TypeScript, (B) Next.js + TypeScript + an ORM. The machine has Node 24, pnpm 10, PostgreSQL 16, PHP 8.2 and Composer 2.9, so both were feasible. The repository was empty.

**Options.**

| Criterion | A — Laravel + Vue + Inertia | B — Next.js + TypeScript + Prisma |
|---|---|---|
| Languages | PHP + TypeScript | TypeScript only |
| Auth, queues, policies | Built in | Assembled (done here: sessions, RBAC, audit) |
| Type safety across UI and server | Partial (two languages) | End to end |
| Relational integrity, transactions | Eloquent, good | Prisma + hand-written SQL for triggers, checks, views |
| Mobile-first field and client UI | Vue | React |
| Reporting | Mature ecosystem | SQL views + React charts |
| Deployment | PHP host + queue worker | Node host |

**Choice.** B.

**Reasoning.** One language for UI, server and tests keeps a small team fast and lets the same validation schemas run in the form and on the server. The three experiences (admin, field, client portal) share one codebase and one data layer. The integrity rules this product depends on (append-only history, reviewer ≠ submitter, one pending submission) are enforced in PostgreSQL itself, so they do not depend on the framework.

**Honest note.** Sections 1–11 of the specification arrived after implementation had started on the user's approval of this stack ("stack ok"). The comparison above was written afterwards. Laravel would also have been a sound choice; switching now would discard a tested foundation for no clear gain.

**Consequences.** Authentication, authorization, background jobs and notifications are our own code and must be covered by tests (they are). PHP is not used.

---

## D-002 — Modular monolith with three UI areas

**Status:** accepted

**Context.** Admin, project chief and client work on the same records with different permissions.

**Choice.** One application. Routes are grouped as `/admin` (back office), `/field` (chiefs and technicians, phone-first) and `/portal` (clients). Business logic lives in the modules under `src/modules` (see D-015; originally `src/server/services`), never in pages.

**Consequences.** No network boundary between modules; one deployment; transactions can span modules.

---

## D-003 — Database-backed sessions, own authentication

**Status:** accepted

**Options.** Stateless signed cookies (JWT); an authentication library; database sessions.

**Choice.** A random session token in an httpOnly cookie; only its SHA-256 hash is stored in `sessions`. Passwords use scrypt (N=2^17, r=8, p=1) from Node's standard library.

**Reasoning.** "Deactivation ends all sessions immediately" (CHF-07) needs server-side revocation, which stateless tokens cannot give. No external dependency is needed for hashing.

**Consequences.** One indexed lookup per request. Lockout after 5 failed sign-ins for 15 minutes is per account.

---

## D-004 — Permissions in the database, scopes in the queries

**Status:** accepted

**Choice.** Roles, permissions and the role-permission matrix are tables, seeded from `src/domain/permissions.ts` and editable afterwards. Every service takes an `AccessContext` and checks the permission; data scope (assigned project, own customer) is part of the SQL filter. A record outside the caller's scope is reported as "not found".

**Consequences.** Hiding a button is never the control. PostgreSQL row-level security for client-reachable tables is planned as a second layer (Phase 7).

---

## D-005 — Append-only history enforced by triggers

**Status:** accepted

**Choice.** `audit_log` and every history, review and event table reject `UPDATE`, `DELETE` and `TRUNCATE` through a trigger.

**Consequences.** Corrections are new rows. Test code clears these tables through one helper that disables triggers for its own transaction.

---

## D-006 — Files: private storage behind an interface

**Status:** accepted

**Context.** Docker is not installed on the development machine, so a local S3-compatible server (MinIO) is not available.

**Choice.** `FileStorage` interface with a local-disk implementation (`.storage/`, outside the web root). Content leaves only through `GET /api/files/{id}`, which checks access to the record the file is attached to and then streams the bytes. File type is decided from content, not from the name.

**Consequences.** No public URLs exist. An S3-compatible implementation of the same interface (answering with a short-lived signed URL) is added for hosted deployment (Phase 7).

---

## D-007 — Page caching features disabled

**Status:** accepted

**Context.** The Next.js 16 template enables Cache Components and partial prefetching.

**Choice.** Both are off. Every route renders per request.

**Reasoning.** Every screen depends on the signed-in user and their permissions. A deactivated account or changed permission must take effect on the next request; correctness outranks instant navigation for a back-office tool.

**Consequences.** Slightly slower navigation. Can be revisited per route later with measurements.

---

## D-008 — Private development database cluster

**Status:** accepted

**Context.** PostgreSQL 16 is installed, but its superuser password is unknown to the tooling and Docker is absent.

**Choice.** `scripts/db.mjs` creates and runs a separate cluster in `.pgdata/` on port 5433 using the installed binaries, with databases `elev_dev` and `elev_test`.

**Consequences.** No password prompts, nothing touches the machine's main PostgreSQL service. The cluster accepts local connections only and is for development data only.

---

## D-009 — Seven-phase roadmap replaces the five-phase one

**Status:** accepted

**Context.** Specification §3 lists five phases; §23 (added later, mandatory) lists seven.

**Choice.** §23 governs. In-app notifications, audit logging and file storage move into Phase 1 because Phase 2 acceptance scenarios depend on them.

---

## D-010 — Visual design follows specification §6

**Status:** accepted (replaces an earlier petrol-blue and amber draft built before §6 was available)

**Choice.** Dark navy sidebar, very light grey page, white surfaces, one blue accent, subtle borders. Typeface: IBM Plex Sans. Status colours (green, amber, red) carry meaning only.

**Consequences.** The sidebar lists a module only once it exists and only for users allowed to use it, so there are no dead links (§8 "no fake interactions"). Header search is added when there is something to search (Phase 2).

---

## D-011 — Maintenance request and intervention are separate records

**Status:** accepted

**Choice.** The request owns the decision (approved, rejected), the intervention owns execution (scheduled date, assignee, report). The client-facing status is computed from both. The client's preferred date lives only on the request; the confirmed appointment only on the intervention.

**Consequences.** No duplicated status to keep in sync; "requested" and "confirmed" dates cannot be confused. Details: `ARCHITECTURE.md` §5.5.

---

## D-012 — Derived data is not stored

**Status:** accepted

**Choice.** Elevator maintenance history, "project eligible for handover", overdue tasks and client display status are views or computed values. `project_assignments` and `user_project_assignments` from the specification are one table.

**Consequences.** One source of truth per fact (specification §20).

---

## D-013 — Money as exact decimals with a currency column

**Status:** accepted (applies from Phase 6)

**Choice.** Amounts are `numeric(14,3)` (TND has three decimal places) with a `currency` code column defaulting to the company setting. No floating point in financial calculations.

---

## D-014 — Prisma 7 stable, not the release candidate

**Status:** accepted

**Context.** The npm `latest` tag of `prisma` pointed at 8.0.0-rc while `@prisma/client` latest was 7.10.1.

**Choice.** Pin `prisma`, `@prisma/client` and `@prisma/adapter-pg` to 7.10.1. Partial unique indexes use the `partialIndexes` preview feature; checks, triggers and views are hand-written SQL inside the migrations.

---

## D-015 — Independent modules in one application, not microservices

**Status:** accepted (2026-12-05, chosen by the product owner)

**Context.** The product owner asked for microservices "to simplify the updates". Separate services would mean a rewrite of what exists, a network call wherever one module needs another, and the loss of single-transaction operations the specification relies on (a task approval that also writes the audit entry and the notification; a project created together with its customer and building). The goal behind the request is that one area can be changed without touching or breaking the others.

**Choice.** One deployable application made of independent modules under `src/modules/<name>`. Each module:

- owns its database tables; no other module queries them;
- exposes a small public interface, its `index.ts`; nothing else is imported from outside;
- declares the modules it may call; circles are refused.

`src/modules/registry.ts` is the map (purpose, tables, dependencies). `tests/unit/module-boundaries.test.ts` enforces it on every test run, and an ESLint rule flags a deep import while typing. The shared kernel (`src/server`: database client, errors, permission check, audit log, reference counters, validation) knows no module.

**Accepted compromise.** A module may *read through a relation* in its own query (a project list shows the customer name). Each such join is a place to replace with a call or a copied field if the module is ever extracted. Writes never cross modules: `projects` creates a customer only by calling `customers`.

**Consequences.** An update to one area is confined to one folder plus, at most, its public interface. Operations that span modules stay atomic because the caller passes its transaction (`createCustomerIn(tx, …)`). Moving a module to its own service later means keeping its `index.ts` as the contract and replacing the calls listed under `dependsOn`; nothing is deployed separately today.

---

## D-016 — Astryx design system for the interface

**Status:** accepted (2026-12-05, requested by the product owner)

**Context.** The first screens were hand-styled with Tailwind utility classes. The product owner asked for the Astryx design system (Meta, MIT licence) and for a simpler experience.

**Choice.** `@astryxdesign/core` 0.7.19 with a project theme in `src/themes/elev` that extends the neutral theme: navy navigation rail, blue accent, light grey page background, IBM Plex Sans (specification §6). Rules followed in page code: Astryx components for layout and controls, no raw `div`, no inline styles, no hard-coded colours; colours and density change only in the theme.

- `src/ui/ds.tsx` is the single client-side bridge that re-exports Astryx components, so server-rendered pages can compose them and an Astryx upgrade touches one file.
- `src/ui/fields.tsx` wraps the controlled Astryx inputs as plain form fields (`name`, `label`, `defaultValue`) for server-action forms; `FormMessages` shows the result of a submission (an error interrupts screen readers, a confirmation is announced politely).
- `src/ui/data-table.tsx` wraps the Astryx table; columns have minimum widths, and a table scrolls sideways on a phone instead of breaking words.
- After editing the theme run `pnpm theme:build`. `pnpm exec astryx doctor --built .` must report no failure before a delivery.

**Consequences.** Tailwind remains only as the token-backed utility layer Astryx ships. Required fields carry "Required" in their accessible name, and choices are comboboxes, not native selects; the browser tests are written against that. Version 0.7 is pre-1.0: upgrades go through `astryx upgrade` and the full browser suite.

## D-017 — Live updates over server-sent events, announced by the database

**Status:** accepted (2026-12-05, requested by the product owner: "websocket realtime data change without reloading")

**Context.** Screens showed what was true when they were loaded; a person had to reload to see a task assigned to them or an approval that had arrived. The request named WebSockets. A route handler of this Next.js version cannot hold a WebSocket (its documentation says the connection closes once the response is generated), so WebSockets would need a second server process to run, deploy and secure. The product owner chose the option built into the application.

**Choice.** Server-sent events from the same application, fed by PostgreSQL `LISTEN`/`NOTIFY`.

- `src/server/live.ts`: `publishLive(tx, event)` calls `pg_notify` on the channel `app_live` **inside the transaction of the change**. PostgreSQL delivers a notification only when its transaction commits, so a rolled-back change announces nothing, and every running copy of the application receives it.
- Nothing has to remember to announce: `writeAudit` announces `{type: "changed", entity}` and `notify` announces `{type: "notified", userIds, title, linkPath}`. Every business change already writes an audit entry (rule of D-006), so every business change is announced.
- One listening connection per process, shared by all open streams; it reconnects by itself.
- `GET /api/live` (session required, 401 otherwise) streams the events. A "changed" event carries only the kind of record; a "notified" event is sent only to its recipients. The stream sends a keep-alive every 25 seconds and ends after 10 minutes, so the browser reconnects and the session is checked again.
- `src/ui/live.tsx` (in the top bar of every signed-in page): on "changed" it calls `router.refresh()`, at most once per quarter second and only while the tab is visible; a hidden tab catches up when it is looked at, and a screen that lost the connection catches up when it is back. On "notified" it also shows the notification title with an "Open" button. A dot shows whether the screen is live.

**Why not send the data itself.** The page re-reads through the same services as a normal load, so the permission rules stay in one place and nothing confidential travels on the stream. The cost is one re-read per change per open screen, which is small at this size (tens of people).

**Consequences.** What a person is typing is kept: a refresh replaces server-rendered content, not client state. A reverse proxy must not buffer the stream (the response sets `X-Accel-Buffering: no`). If re-reading on every change becomes too heavy, the "changed" event already names the kind of record, so screens can ignore the kinds they do not show.

## D-019 — The client's scope travels with the session; a request keeps what was asked

**Status:** accepted (2026-12-06)

**Choice.**

- **Scope in the access context.** For a client account `loadAccessContext` fills `customerId` and `buildingIds` (`"all"` or a list). `clientBuildingScope(ctx)` in the customers module turns them into a query filter and throws for anyone who is not a client. Every portal read and the request submission go through it, so the filter is part of the query, never a check after loading. A record outside the scope answers "not found", the same as a record that does not exist.
- **The form is not trusted.** The request form posts only an elevator; the service looks that elevator up inside the caller's scope and takes the customer and building from what it finds.
- **What was asked never changes.** The preferred date and time, the elevator, the description and the author are frozen by a database trigger. A confirmed appointment will be a separate fact on the intervention (Phase 5). The client status is computed by `clientStatus` (`src/domain/maintenance-request.ts`) and has no "appointment" value while no visit exists.
- **Confirmation screen.** After sending, the client lands on the request's own page with `?submitted=1`: reference, requested date, and the sentence that the date is a wish. The same address without the parameter is the page they return to later.
- **Portal accounts keep one role.** A client account holds the `client` role only; changing its roles is refused.

**Why.** Client isolation is the highest-risk rule of the portal (CLP-04, CLP-05). One scope function used by every query is easier to audit than a filter repeated per page, and the database constraints hold even if a query forgets it for a write.

**Consequence.** Row-level security in the database (P7-004) remains the second line of defence, not yet built.

## D-018 — One next action per screen; forms open on demand

**Status:** accepted (2026-12-05, after the product owner found the screens crowded, unclear, plain and hard to use on a phone)

**Choice.** Rules for every screen from now on:

- **What needs me comes first.** The administration home opens with "Needs you" (`getAttention` in the dashboard module): completions and tasks to approve, blocked and unassigned tasks, projects without a chief, late projects, each row leading to the screen where the decision is taken. The field home opens with "Next up": the single task to open first (`groupMyTasks` in `src/domain/task-order.ts`: a correction first, then late work, then work in hand, then work to start).
- **One main action per screen.** A task shows one large button for the step that moves it forward and a sentence that explains it; everything else (update progress, report a blocker, return, reassign) opens from a smaller button.
- **Forms open on demand.** `ActionDialog` (`src/ui/action-dialog.tsx`) shows a form in a dialog on wide screens and in a sheet from the bottom on a phone. It closes when the form is saved and confirms with a short message. A form that is the purpose of its page (new project, final completion) stays on the page.
- **One part of a record at a time.** A project is split into parts (`?tab=overview|tasks|team|elevators|completion`); each part is a link, so it can be bookmarked and survives a live refresh.
- **Rows, not tables, on a phone.** The field area lists work as rows the whole width of the screen (`src/ui/work-lists.tsx`); the navigation is a bar at the bottom. The administration keeps tables.
- **Deadlines in words.** "Due in 3 days", "2 days late" (`dueLabel`), red once late.

Icons come from `lucide-react` through `src/ui/icons.tsx`, by meaning.

## D-020 — Reads are measured: one statement per read, an index for every search, screens re-read only what concerns them

**Status:** accepted (2026-12-06)

**Context.** The application goes to production. Each read was checked for the usual causes of a slow application: one statement per row of a list ("N+1"), reading more than is shown, searches without an index, missing caching, and what stops a second copy of the application from running behind a load balancer.

**What was found, with the measure.**

| Question | Finding | Measure |
|---|---|---|
| N+1 | None: no read sends more statements when there is more data. But every related table cost one more statement (Prisma's default), so one screen sent up to 65 | 35 reads: 382 statements before, 84 after; the largest 65 to 10 |
| Reading too much | The session lookup read the whole account row, password hash included, in 2 statements, on every request | 1 statement, named columns only |
| Missing indexes | 7 reads went through a whole table | Unread count 88 ms to 0.14 ms on 500,000 notifications; newest requests 46 ms to 0.09 ms on 100,000 requests |
| Caching | Every photo was sent again in full on every view | A browser that has the file is answered "unchanged" (304), the content is not read |
| Bottleneck | Every save made every open screen re-read its data | Only the screens that show that kind of record re-read |
| Load balancing | Nothing told a load balancer whether a copy can serve; the pool size was fixed | `/api/health`; `DATABASE_POOL_MAX`; `DEPLOYMENT_VERSION` |

**Choice.**

- **The database joins.** Prisma's `relationJoins` is on: a read with related rows is one SQL statement. `tests/integration/query-budget.test.ts` counts the statements of every read a screen uses on a small world and again after it has more than doubled; the counts must be equal, and none may exceed ten.
- **Every search has an index.** `tests/integration/index-coverage.test.ts` hands each statement of each read back to PostgreSQL with `EXPLAIN` while full-table reads are switched off. A table still read from end to end has no index for that search: the test fails. Tables that stay small, and the two lists of everything not archived, are named in the test.
- **One statement per request for the session.** Session, person, permissions and client scope are read together (`resolveSession`). There is still no cache between requests: a revoked session or a changed permission must take effect on the next request (D-007).
- **Files are revalidated, not re-sent.** A stored file never changes, so its checksum is its validator (`ETag`). `Cache-Control: private, no-cache` makes the browser ask every time, so access is checked on every request; the answer is 304 when the browser already has the file. Trade-off against the earlier `no-store`: the browser may keep a copy on the device's disk. It is shown only after the server has confirmed access again.
- **A change concerns some screens.** `src/domain/live-scope.ts` lists, per screen, the kinds of record it shows. A screen or a kind that is not listed is treated as concerned, so a new screen is correct before it is cheap. Open screens also wait a different fraction of a second before asking, so they do not all ask at once.
- **Several copies.** The application keeps no state in memory between requests (sessions are in the database; live updates reach every copy through PostgreSQL). `/api/health` answers 200 or 503 without detail. Each copy keeps `DATABASE_POOL_MAX` connections plus one for live updates.

**Still to do before a second copy can run** (not done, see `TASKS.md`): uploaded files are on the local disk of one machine (P7-005); `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` must be set to the same value for every copy at build time; the load balancer must not buffer `/api/live` and must allow connections idle for more than 25 seconds.

**Also still open:** lists are capped or whole, not paginated (P7-007); expired sessions are never deleted (P7-006); photos are shown at full size, there are no thumbnails (X-007); no load test has been run, so the number of people one copy serves is not known.
