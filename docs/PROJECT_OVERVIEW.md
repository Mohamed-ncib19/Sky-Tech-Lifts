# Project Overview

> **Document status (2026-12-05):** Specification sections 12–23 are fully integrated.
> Sections 1–11 of the original specification were not available when this was written.
> Anything derived from them is marked **[ASSUMED]** and must be confirmed against the original text.

## What this product is

A management platform for an elevator installation and maintenance company (working title: **Elevator Company Management Platform**).

It gives full traceability across one chain:

**project creation → elevator installation → final photographic approval → handover → client maintenance requests → intervention execution → after-sales history**

## Three connected experiences, one data set

| Experience | Who | What they do | Where |
|---|---|---|---|
| **Admin** | Super Admin, Admin, Project Manager, Finance | Controls the business: creates accounts, manages projects, assigns chiefs, approves work, supervises maintenance | `/admin` (desktop-first) |
| **Field** | Project Chief, Technician | Executes assigned work: tasks, progress photos, final installation evidence, maintenance interventions and reports | `/field` (mobile-first) |
| **Client portal** | Client users (hotels, building managers) | Sees own buildings and elevators, requests maintenance with a preferred date, tracks status and history | `/portal` (mobile-first) |

All three read and write the same business records. What differs is the permission set and the data scope each user is allowed to see.

## Core rules that shape everything

1. **Approval is never self-service.** A project is not completed because a chief changes a status. Completion, task approval, maintenance request approval and intervention validation are separate decisions made by an authorized reviewer who is not the submitter.
2. **Evidence is mandatory.** Final completion requires photographs in admin-configured categories. Evidence is stored as a dedicated submission with many files, never as a URL on the project.
3. **Requested is not confirmed.** The date a client asks for and the appointment the administrator confirms are different facts stored in different places.
4. **History is append-only.** Rejections, resubmissions, reschedules and reassignments add records. Nothing is overwritten or deleted.
5. **Access control lives on the server.** Every query is scoped by role and assignment. Hiding a button is never the control.
6. **One source of truth per fact.** Derived views (elevator maintenance history, client-facing request status) are computed, not stored twice.

## Scope

### In scope — defined by sections 12–23

- Project chief accounts, profiles, dashboards, project assignment and reassignment
- Task management with approval workflow and full status history
- Final project completion submission with photographic evidence and admin review
- Client accounts and client portal
- Maintenance requests, admin review, appointment confirmation, chief assignment
- Maintenance intervention execution, reports, parts used, photos, admin validation
- Maintenance history per request and per elevator, with audit trail
- Seven-role granular permission model
- In-app notifications with read/unread state and links

### In scope — baseline [ASSUMED from sections 1–11]

- Customers and buildings
- Projects and project milestones
- Elevator profiles and technical specifications
- Handover and after-sales workflow
- Maintenance contracts
- Inventory and suppliers
- Finance: invoices and payments
- Dashboards, reporting, analytics

### Extension points (not built in v1)

- Email / SMS / push delivery of notifications (the in-app record is the source; delivery channels plug in later)
- Client acceptance of proposed dates as a formal step (v1: the client replies in the request message thread)
- Native mobile apps (v1: responsive web)

## Roles

Super Admin, Admin, Project Manager, Project Chief, Technician, Client, Finance.
Details: `ARCHITECTURE.md` §4 and `REQUIREMENTS.md` §19.

## Proposed technology [ASSUMED — confirm against sections 1–11]

| Concern | Choice |
|---|---|
| Application | One TypeScript web application (Next.js, App Router) serving all three experiences |
| Database | PostgreSQL |
| Data access | Prisma, behind a scoped repository layer |
| File storage | S3-compatible private bucket (MinIO locally), short-lived signed URLs |
| Validation | Zod schemas shared by forms and server |
| Tests | Vitest (unit, integration against real PostgreSQL), Playwright (end-to-end) |

Exact versions are pinned and checked against current documentation when Phase 1 scaffolding starts.

## Document map

| Document | Answers |
|---|---|
| `REQUIREMENTS.md` | What must the product do? (numbered, testable requirements) |
| `ARCHITECTURE.md` | How is it structured? Workflows, state machines, access control, files |
| `DATABASE_DESIGN.md` | What is stored, how is it related, what is immutable? |
| `EXECUTION_PLAN.md` | In what order is it built, and when is a phase done? |
| `TASKS.md` | The checklist of concrete work items |
| `TESTING_STRATEGY.md` | How is each requirement proven, including scenarios A–G? |

## Definition of done for the product

The mandatory end-to-end scenarios A–G (`TESTING_STRATEGY.md` §4) pass as automated tests, together with the negative authorization suite.
