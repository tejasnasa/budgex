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

| Variable         | Required | Purpose                                                                                                                                 |
| ---------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`   | Yes      | PostgreSQL connection URL. For local development run `docker compose up -d` and use `postgresql://budgex:budgex@localhost:5432/budgex`. |
| `SESSION_SECRET` | Yes      | Signs sessions. At least 32 characters. Generate one with `openssl rand -base64 32`.                                                    |
| `LOG_LEVEL`      | No       | `debug`, `info`, `warn` or `error`. Defaults to `info`.                                                                                 |

Start the database and the app:

```bash
docker compose up -d
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000).

The app refuses to start if a required variable is missing and names the variables in the error. `.env.example` is generated from the same list the validator uses; after changing `apps/web/server/env-spec.mjs`, run `pnpm env:example`.

## Scripts

| Command            | What it does                                                                                                                        |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev`         | Starts the web app in development mode                                                                                              |
| `pnpm build`       | Builds every workspace package                                                                                                      |
| `pnpm lint`        | Runs ESLint                                                                                                                         |
| `pnpm typecheck`   | Runs TypeScript in check-only mode                                                                                                  |
| `pnpm test`        | Runs unit and component tests with Vitest                                                                                           |
| `pnpm verify`      | Lint, typecheck, tests and production build. This is the main gate and runs in CI.                                                  |
| `pnpm test:e2e`    | Builds and starts the app, then runs Playwright browser tests. Run `pnpm --filter web exec playwright install chromium` once first. |
| `pnpm env:example` | Regenerates `.env.example` from the environment variable list                                                                       |
| `pnpm format`      | Formats with Prettier                                                                                                               |

Integration tests will use the PostgreSQL database from `DATABASE_URL`. In CI a PostgreSQL 17 service container is available with the same credentials as the local Docker Compose database.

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
