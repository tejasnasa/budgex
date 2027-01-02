# Budgex

Budgex is a personal budget tracker and clear finance ledger. Record money in and out, plan budgets and bills, save toward goals, follow debts, understand reports, and ask questions about your money in plain language when optional AI is enabled.

Live site: [https://budgex.vercel.app](https://budgex.vercel.app)

Originally created by Tejas. Licensed under the [MIT License](LICENSE).

## What is included

- Email/password accounts with verification, password reset, rate limits, two-factor authentication, passkeys, session/device management, and full account deletion with export offered first
- Personal workspaces with onboarding, multiple workspaces, invitations and roles
- Accounts, categories, payees, tags, transactions, splits, transfers, reconciliation, search, and saved views
- Budgets, savings goals, recurring bills, debts, and daily net-worth snapshots and reminders
- CSV import, rules, CSV/JSON export, private receipt attachments (JPEG, PNG, WebP, PDF up to 5 MB)
- Reports and charts, privacy mode, light/dark themes, responsive layout, installable PWA shell with an offline fallback page
- Optional Ask Budgex and Type to add features through DeepSeek, off until enabled and bounded by per-user and monthly limits
- Demo workspaces that keep sample data isolated and can be removed in one step
- Transactional email through Resend with a database outbox fallback for local development and tests

## Monorepo layout

- `apps/web` - Next.js App Router website, server actions, API routes, Prisma schema, database scripts and E2E tests
- `packages/core` - pure TypeScript money, calendar, splits, budgets, goals, schedules, debt payoff, imports, reports and settlement maths
- `packages/tokens` - shared theme token definitions
- `legacy` - original app preserved for reference only; it is not part of the current build or runtime

## Local setup

Requirements: Node.js 24+, pnpm 12+, Docker (or another PostgreSQL 17 instance).

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Start the local database:
   ```bash
   docker compose up -d db
   ```
3. Create the root environment file:
   ```bash
   cp .env.example .env
   ```
   Set `DATABASE_URL` (the Docker Compose default works) and a `SESSION_SECRET` of at least 32 characters. Optional service keys can stay empty; the app works with AI and live email disabled.
4. Apply migrations and the Prisma client:
   ```bash
   pnpm --filter web db:setup
   ```
   `db:setup` runs `prisma migrate deploy` and seeds a local demo account. The seed never sends live email, even when `RESEND_API_KEY` is present in `.env`.
5. Start the development server:
   ```bash
   pnpm --filter web dev
   ```
   Open [http://localhost:3000](http://localhost:3000). To try the seeded ledger, sign in with `demo@example.com` and `BudgexDemo!2026`.

Without `RESEND_API_KEY`, development email is written to `EMAIL_OUTBOX_DIR` (default `.mail/`). Receipts are stored under `RECEIPTS_DIR` (default `.receipts/`) unless `RECEIPTS_STORAGE=database` is set.

## Environment variables

The full annotated list lives in [`.env.example`](.env.example), generated from `apps/web/server/env-spec.mjs`. The essentials are:

- Required: `DATABASE_URL`, `SESSION_SECRET`
- Public/auth: `BETTER_AUTH_URL` (defaults to `http://localhost:3000`)
- Email: `RESEND_API_KEY`, `EMAIL_FROM`, `RESEND_WEBHOOK_SECRET`, `EMAIL_OUTBOX_DIR`
- Optional AI: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL`
- Operations: `LOG_LEVEL`, `DAILY_JOB_SECRET`, `CRON_SECRET`, `RECEIPTS_DIR`, `RECEIPTS_STORAGE`, `DATABASE_POOL_MAX`

After editing the env spec, regenerate the example with `pnpm env:example`. Production setup, deployment, monitoring and backups are documented in [`docs/operations.md`](docs/operations.md).

## Verification

Run the workspace checks and production build:

```bash
pnpm verify
```

Run the core package tests with coverage, or the web app unit and integration tests:

```bash
pnpm --filter @budgex/core test:coverage
pnpm --filter web test
```

Install Playwright's Chromium and WebKit browsers, then run the E2E suite:

```bash
pnpm --filter web exec playwright install chromium webkit
pnpm test:e2e
```

The E2E suite requires a local PostgreSQL database in `DATABASE_URL`, a `SESSION_SECRET` of at least 32 characters, and `BETTER_AUTH_URL=http://localhost:3000`. It creates its own test users against the local database, disables live Resend and DeepSeek keys, and keeps email and receipt artifacts inside temporary E2E folders.

Useful checks:

```bash
pnpm --filter web format:check
pnpm --filter web lint
pnpm --filter web typecheck
pnpm audit --prod --audit-level moderate
```

## Database and operations

- The production database is the `budgex` database on Aiven PostgreSQL. Do not import data from the old database; `OLD_DATABASE_URL` is not read by the app.
- `pnpm --filter web db:backup`, `db:restore` and `db:check` load the root `.env`, add SSL for non-local hosts, and support logical JSON backups including stored receipt bytes.
- `GET /api/health` checks database connectivity and returns `503` when unavailable.
- Resend delivery events are received at `/api/webhooks/resend`; Vercel Cron calls `/api/jobs/daily` at `23:00 UTC`.
- Security headers, CSP, mutation rate limits, same-origin checks, and attachment validation are enabled in the web app. Report sensitive issues privately to the maintainer rather than opening a public issue.

See [`docs/operations.md`](docs/operations.md) for deployment, monitoring, backup/restore, retention and old-database retirement procedures.

## License

MIT. Copyright (c) Tejas. See [LICENSE](LICENSE).
