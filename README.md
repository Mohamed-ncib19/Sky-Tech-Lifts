# Sky-Tech-Lifts

## Requirements

- Node.js 24 and pnpm 10
- PostgreSQL 16 binaries on `PATH` (`initdb`, `pg_ctl`, `psql`). Docker is not needed.
- Microsoft Edge (only for the end-to-end tests)

## Installation

```bash
git clone https://github.com/Mohamed-ncib19/Sky-Tech-Lifts.git
cd Sky-Tech-Lifts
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

Production:

```bash
pnpm build
pnpm start
```

## Environment

`.env` is not committed. `.env.example` lists the variables:

| Variable | Meaning |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `STORAGE_DIR` | Private directory for uploaded files |

The development database accepts local connections without a password and is for development data only.
