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

**Choice.** One application. Routes are grouped as `/admin` (back office), `/field` (chiefs and technicians, phone-first) and `/portal` (clients). Business logic lives in `src/server/services`, never in pages.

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
