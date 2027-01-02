# Budgex operations

This runbook covers the live website, deployment, configuration, monitoring, backups, restore practice, retention, and retirement of the old database.

## Service overview

| Component           | Current setup                                                                                        |
| ------------------- | ---------------------------------------------------------------------------------------------------- |
| Web app             | Next.js App Router in `apps/web`, deployed on Vercel project `tejas-nasas-projects/budgex-yfv7`      |
| Live URL            | `https://budgex.vercel.app`                                                                          |
| Database            | Aiven PostgreSQL database `budgex`; the app uses only the new `DATABASE_URL`                         |
| Transactional email | Resend from `Budgex <hello@tejasnasa.me>`; local/test/seed runs use the file outbox                  |
| Resend webhook      | `https://budgex.vercel.app/api/webhooks/resend` for `email.bounced` and `email.complained`           |
| Optional AI         | DeepSeek through the OpenAI-compatible API; off by default per workspace                             |
| Receipt storage     | `RECEIPTS_STORAGE=database` in production (`StoredFile`); local filesystem outside Vercel by default |
| Background work     | Vercel Cron calls `GET /api/jobs/daily` at `0 23 * * *` UTC (23:00 UTC)                              |
| Health check        | `GET /api/health`                                                                                    |

The Vercel project root directory is `apps/web`, the framework is Next.js, and the Node.js version is `24.x`. Functions run in `bom1` (Mumbai) with Fluid compute enabled, configured in `apps/web/vercel.json` and the Vercel project settings, so they are close to the Bengaluru Aiven database. The Postgres pool is registered with Vercel's `attachDatabasePool` so idle connections close before an instance suspends.

## Configuration

The annotated canonical list is [`.env.example`](../.env.example), generated from `apps/web/server/env-spec.mjs`. Secrets belong in the root `.env` locally and in Vercel project environment variables for hosted deployments. Never commit `.env` files or live keys.

| Variable                | Required           | Notes                                                                                                                                                                                                                                                               |
| ----------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`          | Yes                | PostgreSQL connection URL. Use the Docker Compose URL locally and the Aiven `budgex` database in production.                                                                                                                                                        |
| `SESSION_SECRET`        | Yes                | At least 32 characters. Rotating it signs out existing sessions.                                                                                                                                                                                                    |
| `BETTER_AUTH_URL`       | Production         | Public origin used for auth callbacks, links and secure cookies. Set to `https://budgex.vercel.app` in production.                                                                                                                                                  |
| `LOG_LEVEL`             | No                 | `debug`, `info`, `warn`, or `error`. Defaults to `info`.                                                                                                                                                                                                            |
| `RESEND_API_KEY`        | Production email   | Without it, development writes messages to the outbox and production email sending is refused.                                                                                                                                                                      |
| `EMAIL_FROM`            | Production email   | Verified Resend sender, for example `Budgex <hello@tejasnasa.me>`.                                                                                                                                                                                                  |
| `RESEND_WEBHOOK_SECRET` | Production webhook | Signing secret for the Resend webhook endpoint.                                                                                                                                                                                                                     |
| `EMAIL_OUTBOX_DIR`      | No                 | Local outbox directory when `RESEND_API_KEY` is absent. Defaults to `.mail`.                                                                                                                                                                                        |
| `DEEPSEEK_API_KEY`      | No                 | Enables optional AI features when present; leave empty to keep AI unavailable.                                                                                                                                                                                      |
| `DEEPSEEK_BASE_URL`     | No                 | Defaults to `https://api.deepseek.com`.                                                                                                                                                                                                                             |
| `DEEPSEEK_MODEL`        | No                 | Defaults to `deepseek-flash`; production is configured with `deepseek-flash`.                                                                                                                                                                                       |
| `DAILY_JOB_SECRET`      | Production cron    | Shared secret required by `/api/jobs/daily` via `Authorization: Bearer ...` or `x-job-secret`.                                                                                                                                                                      |
| `CRON_SECRET`           | Production cron    | Vercel sends this as the bearer token for cron invocations. Keep it equal to `DAILY_JOB_SECRET`.                                                                                                                                                                    |
| `RECEIPTS_DIR`          | No                 | Local receipt directory when local storage is used. Defaults to `.receipts`. Keep it out of git.                                                                                                                                                                    |
| `RECEIPTS_STORAGE`      | No                 | `local` or `database`. Defaults to `database` on Vercel and `local` elsewhere. Production uses `database`.                                                                                                                                                          |
| `DATABASE_POOL_MAX`     | No                 | Maximum PostgreSQL connections per app process. Defaults to `5` on Vercel and `10` locally. On Vercel the pool is registered with `attachDatabasePool` so idle connections close before the function suspends; keep this low enough for the Aiven connection limit. |

Production Vercel environment also sets `SESSION_SECRET`, `DATABASE_URL`, `BETTER_AUTH_URL`, the Resend values, the DeepSeek values, `DAILY_JOB_SECRET`, `CRON_SECRET`, `RECEIPTS_STORAGE=database`, and `LOG_LEVEL=info`. Update values with `vercel env add`/`vercel env rm` or the Vercel dashboard, then redeploy for changes to take effect.

To rotate a secret: generate the new value, update Vercel production environment variables, redeploy, and verify the related flow. Rotating `SESSION_SECRET` will sign out all users. Rotating the Resend webhook secret requires updating both the Resend webhook endpoint and `RESEND_WEBHOOK_SECRET`. Remove old keys from `.env` and any local shell history.

## Local development

```bash
pnpm install
docker compose up -d db
cp .env.example .env
# Edit .env: set DATABASE_URL and SESSION_SECRET.
pnpm --filter web db:setup
pnpm --filter web dev
```

`db:setup` applies migrations and seeds the local demo account (`demo@example.com` / `BudgexDemo!2026`). The seed script strips `RESEND_API_KEY` before importing the auth code, so it can never send live email for the demo address. Demo workspaces created through the UI are separate `isDemo` workspaces and can be deleted without touching the user's own ledger.

Useful local checks:

```bash
pnpm verify
pnpm --filter web test
pnpm --filter web exec playwright install chromium webkit
pnpm test:e2e
pnpm --filter web format:check
pnpm audit --prod --audit-level moderate
```

E2E needs a local `DATABASE_URL`, `SESSION_SECRET` of at least 32 characters, and `BETTER_AUTH_URL=http://localhost:3000`. It forces live Resend and DeepSeek keys empty, uses temporary outbox/receipt folders, and validates that the database is local before touching it.

## Deployment

The repository branch is `main`. The Vercel CLI is linked from the repository root to `tejas-nasas-projects/budgex-yfv7`; `.vercel/` and `.env.local` are ignored.

1. Pull the latest changes and confirm checks pass locally:
   ```bash
   git pull --ff-only
   pnpm verify
   pnpm test:e2e
   ```
2. Apply database migrations to the production `budgex` database using the root `.env` `DATABASE_URL`:
   ```bash
   pnpm --filter web db:migrate
   pnpm --filter web db:check
   ```
   Take a backup before any migration that changes data or columns (see below). Prefer expand/contract migrations that keep the currently deployed app working during rollout.
3. Deploy the production build. Vercel Git auto-deploy is enabled with `main` as the production branch, so pushing to `main` builds `apps/web` and publishes `https://budgex.vercel.app`. Confirm the deployment commit SHA matches the pushed commit. For an immediate manual release from the repository root:
   ```bash
   vercel --prod --yes --archive=tgz
   ```
   Vercel builds `apps/web` with Node 24. The `--archive=tgz` flag avoids upload size limits when local artifacts are present.
4. Verify the live service:
   ```bash
   curl -i https://budgex.vercel.app/api/health
   curl -I https://budgex.vercel.app/
   curl -sS -o /dev/null -w "%{http_code}\n" https://budgex.vercel.app/login
   ```
   Expected: health returns `200` with `{"status":"ok","database":"ok",...}` and `cache-control: no-store`; security headers and CSP are present; the landing page and login page return `200`. Check the latest deployment logs for unexpected errors.
5. Smoke-test sign-up or sign-in with a controlled address only when testing live email or auth, then remove any temporary test account and its workspace/files.

## Health, logs, monitoring and alerts

### Health endpoint

`GET /api/health` runs `SELECT 1` against the database and returns `no-store` JSON:

- `200 {"status":"ok","database":"ok","time":"..."}` when the app and database are reachable
- `503 {"status":"error","database":"unavailable"}` when the check fails; the failure is logged through the error reporter

Configure an external uptime monitor (for example Better Stack, UptimeRobot, or a Vercel cron/monitor) to request `https://budgex.vercel.app/api/health` every 1-2 minutes from at least one region outside the host. Alert when the status is not `200`, `status` is not `ok`, the response takes more than 2 seconds, or TLS fails. Also monitor `https://budgex.vercel.app/` so static/CDN routing failures are caught separately.

### Application logs and errors

The app writes structured JSON logs from `apps/web/server/logger.ts`. Sensitive keys such as passwords, tokens, cookies, email addresses, notes, amounts, API keys and credentials are redacted before output (up to a bounded depth). Set `LOG_LEVEL=debug` temporarily for diagnosis and return it to `info` afterward.

Hosted logs are available in the Vercel dashboard and with the CLI:

```bash
vercel ls budgex-yfv7
vercel logs --deployment <deployment-id>
```

Alerting options with the current setup:

- Enable Vercel deployment/function failure notifications to the maintainer's email, and review runtime error logs after each deploy.
- Configure a Vercel log drain or scheduled log check that alerts on `level: "error"`, HTTP 5xx responses, Prisma connection errors (`P2037`, `53300`), and repeated auth failures.
- Wire an external error tracker through `setErrorReporter` in `apps/web/server/error-reporter.ts` if richer grouping or paging is needed; until then errors go to the structured logger.
- Alert on `/api/health` returning `503`; this catches database connectivity and connection exhaustion. If Aiven reports connection limits, keep `DATABASE_POOL_MAX` low in production and inspect warm serverless instances before raising it.

### Email and Resend webhook

Resend events post to `https://budgex.vercel.app/api/webhooks/resend`. The route:

- returns `503` if `RESEND_WEBHOOK_SECRET` is missing (configuration problem)
- returns `400` for a missing/invalid signature or malformed JSON
- records bounces and complaints so those addresses are suppressed and not emailed again
- logs webhook processing failures and returns `500`

In the Resend dashboard, keep the webhook subscribed to `email.bounced` and `email.complained`, keep the signing secret synced to Vercel, and alert on failed deliveries or a rising bounce/complaint rate. Monitor `EmailDeliveryError`/`EmailNotConfiguredError` log entries and production sign-up verification failures. The local/test outbox is not used in production because production requires `RESEND_API_KEY`.

### Daily job and Cron

`apps/web/vercel.json` schedules `GET /api/jobs/daily` at `0 23 * * *` UTC. Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; the route requires a secret matching `DAILY_JOB_SECRET`, so production sets `CRON_SECRET` and `DAILY_JOB_SECRET` to the same long random value. The job captures net-worth snapshots, creates due-bill notifications, and removes expired idempotency keys. It returns counts plus a per-workspace `errors` array.

Manual trigger:

```bash
curl -sS -H "Authorization: Bearer $DAILY_JOB_SECRET" https://budgex.vercel.app/api/jobs/daily
```

Alert on a non-200 response, missing cron runs, or a non-empty `errors` array. Check Vercel Cron run history after each deployment because the schedule only exists after a successful deployment containing `apps/web/vercel.json`. The route is not a public mutation path; do not remove the secret check.

## Backups and restore practice

The backup format is a logical JSON export of every public table except `_prisma_migrations`, including `bytea` values base64-encoded. When `RECEIPTS_STORAGE=database` (production), receipt bytes live in `StoredFile` and are included automatically. If a deployment uses local receipt storage, back up `RECEIPTS_DIR` separately with the same schedule and access controls.

Scripts load the root `.env` and add SSL automatically for non-local database hosts or `sslmode` URLs. Run them from the repository root with `pnpm --filter web ...`; output and input paths are resolved from `apps/web` unless absolute, so using `../../backups/...` writes to the repository's ignored `backups/` folder. Backups contain private financial data; encrypt them at rest, restrict access, do not commit them, and delete old copies securely.

Take a backup before migrations or risky changes:

```bash
pnpm --filter web db:backup -- --out ../../backups/budgex-$(date -u +%Y%m%dT%H%M%SZ).json
```

Practice restore into an empty database (never restore over production without a fresh verified backup and explicit intent):

```bash
# Create an empty PostgreSQL database first, then point RESTORE_DATABASE_URL at it.
export RESTORE_DATABASE_URL="postgresql://..."
pnpm --filter web db:restore -- --file ../../backups/budgex-YYYYMMDDTHHMMSSZ.json
pnpm --filter web db:check
```

`db:restore` requires migrated tables in the target schema, refuses a non-empty target unless `--replace` is passed, and wraps inserts in a transaction. `db:check` validates seven invariants: positive transaction amounts, positive split amounts, split totals equal transaction amounts, non-negative budget limits, positive goal contributions, balanced two-sided transfers, and valid member roles. A restore is successful only when all checks pass. The restore command prints `Restored N rows across M tables.`; `db:check` should report zero failures for every check.

Backup practice and schedule:

- Before every production migration or data-affecting deploy, take a JSON backup and record the deployment/migration ID.
- Schedule at least one automated backup per day using the same script in a trusted runner with the `DATABASE_URL` secret, store copies encrypted off-site (not only on the app host), retain at least 7 daily and 4 weekly copies, and test a restore into a scratch database regularly (at minimum before major releases or monthly).
- A practiced restore has already been completed locally against an empty database; repeat it after schema changes and keep the test database isolated from production.
- Also keep the pre-migration remote backup of the Aiven database until the restore/launch checks are signed off.

## Data retention and account deletion

- Users can delete their account from Settings after typing `DELETE`; the app offers export first. Account deletion removes solely owned workspaces and their rows, then deletes stored attachment files (database `StoredFile` rows and local files). If the user still owns a shared workspace with other members, deletion is refused until ownership is transferred or members are removed.
- Transactions support soft deletion through `deletedAt`. Soft-deleted transactions are excluded from balances, lists, reports and exports; the database retains them for audit/recovery until they are purged or the workspace is deleted. The daily job removes expired idempotency keys; it does not currently purge soft-deleted transactions automatically.
- Demo workspaces are marked `isDemo`, can be removed in one step, and are never merged into the user's own workspace.
- Operational logs redact sensitive values but may still contain identifiers such as request IDs and workspace/user IDs needed for support. Retain logs only as long as needed for debugging and security review (Vercel's plan retention is typically short-lived; export only what is necessary to an approved log sink).
- Backups and the old database are retained per the schedule below, then securely destroyed.

## Old database retirement

The old database referenced by `OLD_DATABASE_URL` is not used by the current app and has not been imported into the new Aiven `budgex` database. Keep the old database read-only and accessible only to the maintainer until launch plus 30 days (through approximately 2027-02-01 for the 2027-01-02 launch). During that window, do not point the app or scripts at it. After the window:

1. Confirm the old site has been retired and no production deployment references `OLD_DATABASE_URL`.
2. Export a final archive if required by policy, or revoke the old database credentials.
3. Delete the old database/service or leave it disabled with credentials revoked, then remove `OLD_DATABASE_URL` from remaining `.env` files, CI, and hosting settings.
4. Record the retirement date and confirm the new database backup/restore checks remain passing.

## Known manual follow-ups

- Lighthouse mobile checks are run against the landing page and authenticated main screens; keep the 90+ performance, 100 accessibility, LCP below 2.5 s, and CLS below 0.1 targets in release checks.
- A manual check on one real iPhone and one real Android phone and a manual screen-reader pass (VoiceOver/TalkBack) cannot be automated in this environment and should be completed by a person before closing the launch checklist.
- PWA offline support currently caches the app shell/static assets and serves `/offline.html`; full offline mutation queuing is not implemented.
