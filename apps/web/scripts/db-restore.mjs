import { readFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { config as loadDotenv } from "dotenv"
import pg from "pg"

const scriptDir = dirname(fileURLToPath(import.meta.url))
loadDotenv({ path: resolve(scriptDir, "../../../.env"), quiet: true })

const connectionString =
  process.env.RESTORE_DATABASE_URL ?? process.env.DATABASE_URL
if (!connectionString) {
  console.error(
    "Set RESTORE_DATABASE_URL (or DATABASE_URL) to the target database."
  )
  process.exit(1)
}

function argument(name) {
  const index = process.argv.indexOf(name)
  return index >= 0 ? process.argv[index + 1] : undefined
}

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

function quoteIdentifier(value) {
  return `"${value.replaceAll('"', '""')}"`
}

function decodeValue(value) {
  if (
    value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    typeof value.__bytea === "string"
  ) {
    return Buffer.from(value.__bytea, "base64")
  }
  return value
}

async function insertionOrder(client, tables) {
  const edges = await client.query(
    `SELECT DISTINCT tc.table_name AS child, ccu.table_name AS parent
     FROM information_schema.table_constraints tc
     JOIN information_schema.constraint_column_usage ccu
       ON ccu.constraint_name = tc.constraint_name
      AND ccu.table_schema = tc.table_schema
     WHERE tc.constraint_type = 'FOREIGN KEY'
       AND tc.table_schema = 'public'`
  )
  const tableSet = new Set(tables)
  const parents = new Map(tables.map((table) => [table, new Set()]))
  const children = new Map(tables.map((table) => [table, new Set()]))
  for (const row of edges.rows) {
    if (!tableSet.has(row.child) || !tableSet.has(row.parent)) continue
    if (row.child === row.parent) continue
    parents.get(row.child).add(row.parent)
    children.get(row.parent).add(row.child)
  }
  const queue = tables.filter((table) => parents.get(table).size === 0)
  const ordered = []
  while (queue.length > 0) {
    const table = queue.shift()
    ordered.push(table)
    for (const child of children.get(table)) {
      const remaining = parents.get(child)
      remaining.delete(table)
      if (remaining.size === 0) queue.push(child)
    }
  }
  if (ordered.length !== tables.length) {
    for (const table of tables) {
      if (!ordered.includes(table)) ordered.push(table)
    }
  }
  return ordered
}

async function main() {
  const file = argument("--file") ?? process.argv[2]
  if (!file) {
    console.error(
      "Usage: node scripts/db-restore.mjs --file <backup.json> [--replace]"
    )
    process.exit(1)
  }
  const replace = process.argv.includes("--replace")
  const payload = JSON.parse(
    await readFile(resolve(process.cwd(), file), "utf8")
  )
  if (payload.format !== "budgex-logical-backup" || payload.version !== 1) {
    throw new Error("Unsupported backup file format.")
  }

  const client = new pg.Client(clientConfig(connectionString))
  await client.connect()
  try {
    const existingTables = await client.query(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`
    )
    const existing = new Set(existingTables.rows.map((row) => row.tablename))
    const backupTables = Object.keys(payload.tables)
    const missing = backupTables.filter((table) => !existing.has(table))
    if (missing.length > 0) {
      throw new Error(
        `Target schema is missing tables (${missing.slice(0, 5).join(", ")}). Run prisma migrate deploy first.`
      )
    }

    const order = await insertionOrder(client, backupTables)
    let existingRows = 0
    for (const table of order) {
      if (existing.has(table)) {
        const countResult = await client.query(
          `SELECT count(*)::int AS count FROM ${quoteIdentifier(table)}`
        )
        existingRows += countResult.rows[0].count
      }
    }
    if (existingRows > 0 && !replace) {
      throw new Error(
        "Target database is not empty. Restore into an empty database or pass --replace."
      )
    }

    await client.query("BEGIN")
    try {
      if (replace) {
        const reversed = [...existing].reverse()
        if (reversed.length > 0) {
          await client.query(
            `TRUNCATE TABLE ${reversed.map(quoteIdentifier).join(", ")} CASCADE`
          )
        }
      }
      for (const table of order) {
        const rows = payload.tables[table] ?? []
        for (const row of rows) {
          const columns = Object.keys(row)
          if (columns.length === 0) continue
          const values = columns.map((column) => decodeValue(row[column]))
          const placeholders = columns.map((_, index) => `$${index + 1}`)
          await client.query(
            `INSERT INTO ${quoteIdentifier(table)} (${columns.map(quoteIdentifier).join(", ")}) VALUES (${placeholders.join(", ")})`,
            values
          )
        }
      }
      await client.query("COMMIT")
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    }

    const totalRows = Object.values(payload.tables).reduce(
      (sum, rows) => sum + rows.length,
      0
    )
    console.log(`Restored ${totalRows} rows across ${order.length} tables.`)
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
