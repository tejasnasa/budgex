# Budgex

Personal budget tracker: record money in and out, see where it goes, and save toward goals.

The repository is a pnpm workspace managed with Turborepo. The website and server live in `apps/web`; shared packages go in `packages/`.

## Requirements

- Node.js 24
- pnpm 12 (`corepack enable` or install globally)
- Docker (for the local PostgreSQL container), or any PostgreSQL 17 database
- Git

## Getting started

```bash
git clone https://github.com/tejasnasa/budgex.git
cd budgex
pnpm install
cp .env.example .env
```

Fill in `.env` at the repository root:

| Variable                | Required | Purpose                                                                                                                                 |
| ----------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Yes      | PostgreSQL connection URL. For local development run `docker compose up -d` and use `postgresql://budgex:budgex@localhost:5432/budgex`. |
| `SESSION_SECRET`        | Yes      | Signs sessions. At least 32 characters. Generate one with `openssl rand -base64 32`.                                                    |
| `LOG_LEVEL`             | No       | `debug`, `info`, `warn` or `error`. Defaults to `info`.                                                                                 |
| `BETTER_AUTH_URL`       | No       | Public URL used in auth callbacks and email links. Defaults to `http://localhost:3000`.                                                 |
| `RESEND_API_KEY`        | No       | Resend API key for verification and password-reset email.                                                                               |
| `EMAIL_FROM`            | No       | Verified sender address, for example `Budgex <hello@yourdomain.com>`.                                                                   |
| `RESEND_WEBHOOK_SECRET` | No       | Svix signing secret for the Resend webhook that records bounces and complaints.                                                         |
| `EMAIL_OUTBOX_DIR`      | No       | Folder for development emails when `RESEND_API_KEY` is unset. Defaults to `.mail`.                                                      |

Start the database, apply migrations, seed the demo workspace, and run the app:

```bash
docker compose up -d
pnpm --filter web db:setup
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The seeded demo account is `demo@example.com` / `BudgeDemo!2026`; it is for local development and demos only. Use `pnpm --filter web db:migrate` for a hosted database that should not receive demo data.

The app refuses to start if a required variable is missing and names the variables in the error. `.env.example` is generated from the same list the validator uses; after changing `apps/web/server/env-spec.mjs`, run `pnpm env:example`.

## Authentication and email

Accounts use Better Auth with email and password, required email verification, password reset, and rate limits on sign-in, sign-up, verification and reset requests. Signing up provisions a personal workspace, a cash account and starter categories in one database transaction. The signed-in layout checks the real session; `proxy.ts` only handles the fast cookie redirect. Protected pages are listed in `apps/web/lib/auth-routes.ts`.

In development and tests, verification and reset messages are written as JSON files to `EMAIL_OUTBOX_DIR` and the link is logged. Set `RESEND_API_KEY` and a verified `EMAIL_FROM` to send through Resend; configure SPF and DKIM for the sending domain. In production without Resend configured, email delivery fails loudly instead of pretending to send. Point the Resend webhook at `/api/webhooks/resend` with `email.bounced` and `email.complained` events, and set `RESEND_WEBHOOK_SECRET`; suppressed addresses are skipped on future sends.

`/settings` lets a signed-in user update their profile and workspace defaults, review sessions, revoke other devices, and sign out.

## Scripts

| Command            | What it does                                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`         | Starts the web app in development mode                                                                                              |
| `pnpm build`       | Builds every workspace package                                                                                                      |
| `pnpm lint`        | Runs ESLint                                                                                                                         |
| `pnpm typecheck`   | Runs TypeScript in check-only mode                                                                                                  |
| `pnpm test`        | Runs unit and component tests with Vitest                                                                                           |
| `pnpm verify`      | Lint, typecheck, tests and production build. This is the main gate and runs in CI.                                                  |
| `pnpm test:e2e`    | Applies migrations, seeds the demo account, builds and starts the app, then runs Playwright browser tests. Install Chromium once with `pnpm --filter web exec playwright install chromium`. |
| `pnpm env:example` | Regenerates `.env.example` from the environment variable list                                                                       |
| `pnpm format`      | Formats with Prettier                                                                                                               |

Database commands live in the web package: `pnpm --filter web db:generate` regenerates the Prisma client, `db:migrate` applies committed migrations, `db:migrate:dev` creates a migration while developing, `db:seed` loads the idempotent demo workspace and transactions, and `db:setup` runs migrations then the seed.

Integration tests use real PostgreSQL. Each test file creates its own schema, applies the committed migrations to it, and drops the schema afterwards, so files run in parallel without seeing each other's rows. Set `TEST_DATABASE_URL` to point tests at a separate database; otherwise they use `DATABASE_URL`. In CI a PostgreSQL 17 service container is available with the same credentials as the local Docker Compose database. Browser tests use the public schema and run `db:setup` before starting, so the demo account always exists.

The API lives under `/api/v1` and shares the same service functions as server actions and pages. Responses use `{ error: { code, message, fields? } }`; missing records and records owned by another workspace both return `404`, and roles (`OWNER`, `EDITOR`, `VIEWER`) are enforced in the service layer. Money stays in integer minor units and is serialized to plain JSON numbers only at the API boundary.

## Project layout

```
apps/web/           Next.js website and the only server
  app/              routes
  components/ui/    shadcn components; the only place UI SDK is imported
  server/           environment validation, logging, error reporting, services
  scripts/          repository tooling
  e2e/              Playwright tests and saved screenshots
packages/core/      pure TypeScript for money formatting and amount parsing
legacy/             previous version of the app, kept for reference and not part of the workspace
```

In development, `/kitchen-sink` shows every design token and shared component in both themes. It returns 404 in production builds. Phone layout starts below 640px, tablets get the icon rail, and desktops get the full sidebar.

Privacy mode is the eye button in the sidebar or phone header. It replaces every amount with a hidden marker that is also hidden from screen readers, and the choice is remembered on the device.

## Logging and errors

Server logs are structured JSON lines. Passwords, tokens, secrets, cookies, notes, amounts and email addresses are replaced with `[REDACTED]` at any nesting depth. Use the logger and `reportError` from `apps/web/server/` instead of `console` so the same redaction applies everywhere.

## Licence

MIT. Original author: [Tejas](https://github.com/tejasnasa).
