# Elevator Operations

Management platform for an elevator installation and maintenance company: projects, installation, final approval with photographic evidence, client maintenance requests, interventions and after-sales history.

Three areas share one database:

| Area | For | Path |
|---|---|---|
| Administration | Super Admin, Admin, Project Manager, Finance | `/admin` |
| Field work | Project Chief, Technician | `/field` |
| Client portal | Client users | `/portal` |

Progress is tracked in [`TASKS.md`](TASKS.md). Design documents are in [`docs/`](docs/).

## Requirements

- Node.js 24 and pnpm 10
- PostgreSQL 16 binaries on `PATH` (`initdb`, `pg_ctl`, `psql`). Docker is not needed.
- Microsoft Edge (only for the end-to-end tests)

## First-time setup

```bash
pnpm install
cp .env.example .env
pnpm db:start        # creates and starts a private database in .pgdata (port 5433)
pnpm db:migrate      # applies the schema
```

Create the first Super Admin (the password must be changed at first sign-in):

```bash
SEED_ADMIN_EMAIL=you@example.com SEED_ADMIN_PASSWORD='a-long-password' SEED_ADMIN_NAME='Your Name' pnpm db:seed
```

In PowerShell:

```powershell
$env:SEED_ADMIN_EMAIL='you@example.com'; $env:SEED_ADMIN_PASSWORD='a-long-password'; $env:SEED_ADMIN_NAME='Your Name'; pnpm db:seed
```

## Run

```bash
pnpm db:start
pnpm dev             # http://localhost:3000
```

## Commands

| Command | What it does |
|---|---|
| `pnpm dev` | Development server |
| `pnpm build` / `pnpm start` | Production build and server |
| `pnpm db:start` / `pnpm db:stop` | Start or stop the private development database |
| `pnpm db:migrate` | Apply migrations to the development database |
| `pnpm db:seed` | Sync roles and permissions; create the first Super Admin if none exists |
| `pnpm test` | Unit and integration tests (integration uses the `elev_test` database) |
| `pnpm test:e2e` | Browser tests against the test database (starts its own server on port 3100) |
| `pnpm typecheck` | TypeScript check |
| `pnpm lint` | ESLint |

## Layout

```
src/app/          pages and server actions: (auth), admin, field, portal, api/files
src/modules/      one folder per feature area (identity, customers, projects, …), each used through its index.ts
src/server/       shared kernel: database client, errors, permission check, audit, references
src/domain/       permission catalogue, area rules, state machines (pure functions)
src/ui/           shared components
prisma/           schema, SQL migrations (including triggers and checks), seed
tests/            unit, integration (real PostgreSQL), e2e (Playwright)
scripts/db.mjs    private development database
docs/             requirements, architecture, database design, plan, decisions
```

## Rules of the codebase

- Pages and actions never query the database directly. They call a service.
- Every service takes the caller's `AccessContext` and checks the permission itself.
- A record outside the caller's scope is reported as "not found".
- History tables are append-only; the database rejects updates and deletes.
- Tests come first: a behaviour is done when its test has failed and then passed.

## Environment

`.env` is not committed. `.env.example` lists the variables:

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `STORAGE_DIR` | Private directory for uploaded files |

The development database accepts local connections without a password and is for development data only.
