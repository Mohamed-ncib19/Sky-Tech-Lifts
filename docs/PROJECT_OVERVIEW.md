# Project Overview

> **Status (2026-12-05):** Specification sections 1–23 integrated. Phase 1 (foundation) is implemented and tested. Progress: [`../TASKS.md`](../TASKS.md).

## What this product is

An internal business management platform (ERP-style) for a company specialized in elevators for hotels, residential, commercial and office buildings. It is not a presentation website.

It gives management a global view and gives each employee and client one place to do their part. It provides full traceability across one chain:

**project creation → elevator installation → final photographic approval → handover → client maintenance requests → intervention execution → after-sales history**

Questions it must answer: which projects are active or delayed, what is their progress, which elevators are being installed, what is in stock, who is assigned where, what has been paid, what is unpaid, what maintenance is scheduled, which projects are profitable.

## Repository audit (2026-12-05)

| Item | Finding |
|---|---|
| Directory `D:\elev-comp` | Empty before this work. Not a git repository. |
| Existing application code | None. Nothing was overwritten. |
| Node.js / pnpm | 24.21 / 10.33 |
| PostgreSQL | 16 installed and running as a Windows service (superuser password not available to tooling); binaries on `PATH` |
| PHP / Composer | 8.2 / 2.9 (so the Laravel option was feasible) |
| Docker | Not installed |
| Git | 2.55; repository initialised by the scaffold |

Consequences: a private development database cluster is used (decision D-008), and files are stored on local disk behind an interface instead of a local S3 server (D-006).

## Three connected experiences, one data set

| Experience | Who | What they do | Where |
|---|---|---|---|
| **Admin** | Super Admin, Admin, Project Manager, Finance | Controls the business: accounts, projects, assignments, approvals, maintenance supervision, inventory, finance | `/admin` (desktop-first) |
| **Field** | Project Chief, Technician | Executes assigned work: tasks, progress photos, final installation evidence, maintenance interventions and reports | `/field` (phone-first) |
| **Client portal** | Client users (hotels, building managers) | Sees own buildings and elevators, requests maintenance with a preferred date, tracks status and history | `/portal` (phone-first) |

## Modules

| Module | Content | Phase |
|---|---|---|
| A — Dashboard | KPIs, project overview, operational overview, all from real data | 1 (foundation), grows with each module |
| B — Projects | Contracts and jobs, configurable lifecycle stages, milestones, tasks, team, documents, finance, activity | 2–3 |
| C — Elevators | Independent profile per elevator, extensible specifications, status, maintenance history | 2–3 |
| D — Clients and buildings | Customers, contact persons, buildings, linked projects and elevators | 2 |
| E — Employees and teams | Profiles, roles, assignments, activity | 1–2 |
| F — Inventory and suppliers | Catalogue, traceable stock movements, purchases, alerts, allocation to projects | 6 |
| G — Finance and invoices | Customer and supplier invoices, payments, expenses, profitability; TND default | 6 |
| H — Maintenance and after-sales | Contracts, requests, interventions, reports, parts, history | 4–5 |
| I — Documents and reports | Private uploads, categories, links to projects and elevators, reports | 3, 7 |
| Project chiefs, tasks, completion evidence, client portal | Specification §12–§22 | 1–5 |

## Core rules

1. **Approval is never self-service.** Completion, task approval, request approval and report validation are decisions by a reviewer who is not the submitter.
2. **Evidence is mandatory.** Final completion needs photographs in admin-configured categories, stored as a dedicated submission.
3. **Requested is not confirmed.** The client's preferred date and the confirmed appointment are different facts in different places.
4. **History is append-only.** Rejections, resubmissions, reschedules, reassignments and stock movements add records.
5. **Access control lives on the server.** Every query is scoped by role and assignment.
6. **One source of truth per fact.** Derived views are computed, not stored twice.
7. **No invented business rules.** Unknowns are listed in `ASSUMPTIONS.md` and built as configurable defaults.
8. **No fake functionality.** A module appears in the navigation only when it works.

## Technology (decision D-001)

| Concern | Choice |
|---|---|
| Application | Next.js 16 (App Router), React 19, TypeScript — one modular monolith |
| Database | PostgreSQL 16 |
| Data access | Prisma 7 behind services; hand-written SQL for checks, triggers, views |
| Styling | Tailwind CSS 4; design language of specification §6 |
| Validation | Zod 4 |
| Authentication | Own implementation: scrypt passwords, database-backed sessions |
| Files | Private storage behind an interface (local disk now, S3-compatible later) |
| Tests | Vitest (unit, integration on real PostgreSQL), Playwright (browser) |

## What works today

- Sign-in by email or username, lockout, sign-out, forced password change, invitation and reset links
- Seven roles with a permission matrix in the database; three areas separated on the server
- Employees module: create, edit, roles, activate, deactivate (sessions end at once), reset credentials
- Notifications list with read state; audit log; private file service; reference numbers
- 131 unit and integration tests and 9 browser tests pass

## Document map

| Document | Answers |
|---|---|
| `REQUIREMENTS.md` | What must the product do? |
| `ASSUMPTIONS.md` | What did we assume, and what is still unanswered? |
| `DECISIONS.md` | What did we decide, and why? |
| `ARCHITECTURE.md` | How is it structured? Workflows, access control, files |
| `DATABASE_DESIGN.md` | What is stored and what is immutable? |
| `EXECUTION_PLAN.md` | In what order is it built, and when is a phase done? |
| `TESTING_STRATEGY.md` | How is each requirement proven? |
| `CHANGELOG.md` | What changed, when? |
| `../TASKS.md` | What is done, in progress, next, blocked? |
