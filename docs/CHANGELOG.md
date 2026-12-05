# Changelog

Newest first. Only verified changes are listed.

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
