import { mkdir, writeFile } from "node:fs/promises"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { config as loadDotenv } from "dotenv"
import pg from "pg"

const scriptDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(scriptDir, "../../..")
loadDotenv({ path: resolve(repoRoot, ".env"), quiet: true })

const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  console.error("DATABASE_URL is required.")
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

function encodeValue(value) {
  if (Buffer.isBuffer(value)) {
    return { __bytea: value.toString("base64") }
  }
  return value
}

async function main() {
  const output =
    argument("--out") ??
    `backups/budgex-${new Date().toISOString().replaceAll(":", "-")}.json`
  const outputPath = resolve(process.cwd(), output)

  const client = new pg.Client(clientConfig(connectionString))
  await client.connect()
  try {
    const tableResult = await client.query(
      `SELECT tablename FROM pg_tables
       WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
       ORDER BY tablename`
    )
    const tables = tableResult.rows.map((row) => row.tablename)
    const data = {}
    for (const table of tables) {
      const result = await client.query(
        `SELECT * FROM ${quoteIdentifier(table)}`
      )
      data[table] = result.rows.map((row) => {
        const encoded = {}
        for (const [key, value] of Object.entries(row)) {
          encoded[key] = encodeValue(value)
        }
        return encoded
      })
    }

    const payload = {
      format: "budgex-logical-backup",
      version: 1,
      createdAt: new Date().toISOString(),
      tables: data,
    }
    await mkdir(dirname(outputPath), { recursive: true })
    await writeFile(outputPath, JSON.stringify(payload), "utf8")
    const totalRows = Object.values(data).reduce(
      (sum, rows) => sum + rows.length,
      0
    )
    console.log(
      `Backup written to ${outputPath} (${tables.length} tables, ${totalRows} rows).`
    )
  } finally {
    await client.end()
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
