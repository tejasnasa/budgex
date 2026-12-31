# Budgex

Personal budget tracker built as a TypeScript monorepo with Next.js, PostgreSQL, Prisma, Better Auth, and a shared core package for money, dates, budgeting, planning, reporting, and sharing maths.

Originally created by Tejas. Licensed under the MIT License.

## Structure

- `apps/web` — Next.js App Router website, server actions, API routes, and Prisma schema
- `packages/core` — Pure TypeScript money formatting, calendar dates, splits, budgets, goals, recurring schedules, debt payoff, CSV/rules, reports, and shared settlement maths
- `packages/tokens` — Shared theme token definitions
- `legacy/` — Original app preserved for reference

## Local Setup

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Copy `.env.example` to `.env` and fill in `DATABASE_URL` and `SESSION_SECRET`.
3. Apply database migrations and generate the Prisma client:
   ```bash
   pnpm --filter web exec prisma migrate deploy
   pnpm --filter web exec prisma generate
   ```
4. Optionally seed sample data:
   ```bash
   pnpm --filter web db:seed
   ```
5. Start the development server:
   ```bash
   pnpm --filter web dev
   ```

## Optional Environment Variables

- `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL` — Enable optional DeepSeek AI features (`Ask Budgex` and `Type to add`). Budgex works completely with AI turned off.
- `DAILY_JOB_SECRET` — Secret required by `POST /api/jobs/daily` for daily net worth snapshots, bill reminders, and idempotency cleanup.
- `RECEIPTS_DIR` — Local directory for private receipt uploads (defaults to `.receipts`).
- `RESEND_API_KEY`, `EMAIL_FROM`, `RESEND_WEBHOOK_SECRET`, `EMAIL_OUTBOX_DIR` — Transactional email configuration.

## Verification

```bash
pnpm --filter @budgex/core test:coverage
pnpm --filter web typecheck
pnpm --filter web lint
pnpm --filter web test:e2e
```
