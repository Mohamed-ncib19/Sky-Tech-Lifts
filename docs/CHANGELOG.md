# Changelog

Newest first. Only verified changes are listed.

## 2026-12-05 — Phase 2, first vertical slice

### Added
- Customers and buildings: add a customer, add its buildings, list and detail pages ("Clients & Buildings").
- Projects: create with an automatic reference (`PRJ-2026-0001`), customer, building, dates and contract value; list with stage, status and a "Delayed" marker; detail page.
- Elevators: add elevators to a project, each with its own reference (`ELV-2026-0001`) and one of the eight statuses.
- Default project lifecycle: eleven configurable stages seeded by migration.
- Dashboard: reusable KPI cards (active, delayed and completed projects, elevators, installations in progress), recent projects, delayed projects, employee counts. Every figure is counted from the database and hidden from roles without the permission.
- Permission `customer.manage`; the seed now grants a permission that is new to the catalogue to the roles whose defaults include it, without touching a customised matrix.
- Money shown from exact decimal text (`485 000.500 TND`); contract value hidden from people without project-management or finance rights.

### Verified
- 153 unit and integration tests and 15 end-to-end browser tests pass.
- Type check, lint and production build clean. The built application was started against the development database: sign-in page 200, protected page redirects to sign-in, file route 404 without a session.
- `pnpm db:seed` executed against the development database.

### Fixed
- A page whose data the viewer may not see now answers "not found" instead of an error page (employees list for non-administrators).
- Production build no longer traces the whole project because of the storage directory.

### Known gaps in this slice
- Customers: no edit, archive or contact persons yet. Projects: no edit, stage change, manager or team yet (next tasks).
- Until project assignments exist, a person without "view every project" sees only projects they manage, which today means none.

## 2026-12-05 — Phase 1 foundation

### Added
- Project scaffold: Next.js 16.5, React 19, TypeScript, Tailwind CSS 4, Prisma 7.10 on PostgreSQL 16.
- Private development database (`pnpm db:start`), migrations, seed script.
- Accounts: employee creation by initial password or one-time invitation link, forced password change, profile editing, role changes with history, activation and deactivation, credential reset (temporary password or one-time link).
- Sign-in with email or username, account lockout after five failed attempts, database-backed sessions revoked immediately on deactivation or reset.
- Seven roles, thirty permissions, default role matrix stored in the database.
- Three application areas with server-side access checks: `/admin`, `/field`, `/portal`.
- Application shell (navy sidebar, header with notifications and user menu, phone layout with bottom tabs).
- Employees module (list, add, detail) for administrators.
- In-app notifications: storage, per-permission recipients, list, mark read.
- Audit log, append-only at database level.
- Private file storage service with content-based type check and an access-checked download route.
- Reference number generator (`PRJ-2026-0001` style), safe under concurrency.
- Documentation set in `docs/`, task tracker in `TASKS.md`.

### Verified
- 131 unit and integration tests (integration against real PostgreSQL) and 9 end-to-end browser tests: all pass.
- `tsc --noEmit` and `eslint`: clean.

### Changed during the session
- Visual design moved from a draft palette to the navy and blue language of specification §6 (decision D-010).
- "People" renamed to "Employees" to match the specification's module names.
- Page caching features of the framework template disabled (decision D-007).

### Not yet done in Phase 1
- Role and permission configuration screen.
- Dashboard KPIs beyond employee counts (each KPI arrives with its module).
- Continuous integration pipeline.
- Automated enumeration of every server entry point in the authorization suite.
