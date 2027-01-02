import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { config as loadDotenv } from "dotenv"
import pg from "pg"

const scriptDir = dirname(fileURLToPath(import.meta.url))
loadDotenv({ path: resolve(scriptDir, "../../../.env"), quiet: true })

const connectionString =
  process.env.RESTORE_DATABASE_URL ??
  process.env.DATABASE_URL ??
  process.argv[2]
if (!connectionString) {
  console.error("Set DATABASE_URL or pass a PostgreSQL connection string.")
  process.exit(1)
}

const checks = [
  {
    name: "transaction amounts are positive",
    sql: `SELECT count(*)::int AS failures FROM transactions WHERE amount <= 0`,
  },
  {
    name: "split amounts are positive",
    sql: `SELECT count(*)::int AS failures FROM transaction_splits WHERE amount <= 0`,
  },
  {
    name: "split totals equal their transaction amount",
    sql: `SELECT count(*)::int AS failures FROM (
            SELECT t.id
            FROM transactions t
            JOIN transaction_splits s ON s."transactionId" = t.id
            GROUP BY t.id, t.amount
            HAVING sum(s.amount) <> t.amount
          ) mismatches`,
  },
  {
    name: "budget limits are not negative",
    sql: `SELECT count(*)::int AS failures FROM budgets WHERE "limit" < 0`,
  },
  {
    name: "goal contributions are positive",
    sql: `SELECT count(*)::int AS failures FROM goal_contributions WHERE amount <= 0`,
  },
  {
    name: "transfer pairs balance and have two sides",
    sql: `SELECT count(*)::int AS failures FROM (
            SELECT "transferId"
            FROM transactions
            WHERE "transferId" IS NOT NULL
            GROUP BY "transferId"
            HAVING count(*) <> 2 OR min(amount) <> max(amount)
          ) mismatches`,
  },
  {
    name: "member roles are valid",
    sql: `SELECT count(*)::int AS failures FROM members WHERE role NOT IN ('OWNER','EDITOR','VIEWER')`,
  },
]

function clientConfig(url) {
  const parsed = new URL(url)
  const local = new Set(["localhost", "127.0.0.1", "::1"]).has(parsed.hostname)
  if (parsed.searchParams.get("sslmode") === "disable") {
    return { connectionString: url }
  }
  if (parsed.searchParams.get("sslmode") || !local) {
    return { connectionString: url, ssl: { rejectUnauthorized: false } }
  }
  return { connectionString: url }
}

const client = new pg.Client(clientConfig(connectionString))
await client.connect()
let failed = false
const results = []
try {
  for (const check of checks) {
    const result = await client.query(check.sql)
    const failures = result.rows[0]?.failures ?? 0
    results.push({ check: check.name, failures, ok: failures === 0 })
    if (failures > 0) failed = true
  }
} finally {
  await client.end()
}

console.log(JSON.stringify({ ok: !failed, results }, null, 2))
if (failed) process.exit(1)
