import pg from "pg"

import { pgPoolConfig } from "@/server/db"
import { getEnv } from "@/server/env"
import { reportError } from "@/server/error-reporter"

export const dynamic = "force-dynamic"

export async function GET() {
  const client = new pg.Client({
    ...pgPoolConfig(getEnv().DATABASE_URL),
    connectionTimeoutMillis: 5_000,
  })
  try {
    await client.connect()
    await client.query("SELECT 1")
    return Response.json(
      { status: "ok", database: "ok", time: new Date().toISOString() },
      { headers: { "cache-control": "no-store" } }
    )
  } catch (error) {
    reportError(error, { route: "GET /api/health" })
    return Response.json(
      { status: "error", database: "unavailable" },
      { status: 503, headers: { "cache-control": "no-store" } }
    )
  } finally {
    await client.end().catch(() => undefined)
  }
}
