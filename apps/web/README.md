# Budgex web app

Next.js App Router website for Budgex.

See the root [README](../../README.md) for setup, verification, features and environment variables, and [docs/operations.md](../../docs/operations.md) for deployment, monitoring, backups and restore procedures.

Common commands (run from the repository root):

```bash
pnpm --filter web dev
pnpm --filter web db:setup
pnpm --filter web test
pnpm --filter web test:e2e
pnpm verify
```
