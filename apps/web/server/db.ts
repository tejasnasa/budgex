import { PrismaPg } from "@prisma/adapter-pg"
import { attachDatabasePool } from "@vercel/functions"
import pg from "pg"

import { PrismaClient } from "@/generated/prisma/client"
import { getEnv } from "./env"

const globalForDb = globalThis as unknown as {
  __budgexPrisma?: Map<string, PrismaClient>
  __budgexPools?: Map<string, pg.Pool>
}

function clients(): Map<string, PrismaClient> {
  globalForDb.__budgexPrisma ??= new Map()
  return globalForDb.__budgexPrisma
}

function pools(): Map<string, pg.Pool> {
  globalForDb.__budgexPools ??= new Map()
  return globalForDb.__budgexPools
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"])

export function pgPoolConfig(url: string): {
  connectionString: string
  ssl?: { rejectUnauthorized: false }
  max: number
  idleTimeoutMillis: number
  connectionTimeoutMillis: number
} {
  const configuredMax = Number(process.env.DATABASE_POOL_MAX)
  const max =
    Number.isFinite(configuredMax) && configuredMax > 0
      ? Math.floor(configuredMax)
      : process.env.VERCEL
        ? 5
        : 10
  const base = {
    max,
    idleTimeoutMillis: 5_000,
    connectionTimeoutMillis: 10_000,
  }
  try {
    const parsed = new URL(url)
    const sslMode = parsed.searchParams.get("sslmode")
    if (sslMode === "disable") return { connectionString: url, ...base }
    if (sslMode || !LOCAL_HOSTS.has(parsed.hostname)) {
      return {
        connectionString: url,
        ssl: { rejectUnauthorized: false },
        ...base,
      }
    }
  } catch {
    // Fall back to the raw connection string.
  }
  return { connectionString: url, ...base }
}

/**
 * Returns one Prisma client per connection URL. Tests point DATABASE_URL at
 * their own schema, while the app reuses the validated environment URL.
 */
export function getDb(): PrismaClient {
  const url = getEnv().DATABASE_URL
  const existing = clients().get(url)
  if (existing) return existing

  let schema: string | undefined
  try {
    const parsed = new URL(url)
    schema = parsed.searchParams.get("schema") ?? undefined
  } catch {
    schema = undefined
  }

  const pool = new pg.Pool(pgPoolConfig(url))
  pools().set(url, pool)
  if (process.env.VERCEL) {
    // Release idle connections before Vercel suspends this function instance.
    attachDatabasePool(pool)
  }
  const client = new PrismaClient({
    adapter: new PrismaPg(pool, schema ? { schema } : undefined),
  })
  clients().set(url, client)
  return client
}

export async function disconnectDb(): Promise<void> {
  const allClients = Array.from(clients().entries())
  const allPools = Array.from(pools().entries())
  clients().clear()
  pools().clear()
  await Promise.allSettled(allClients.map(([, client]) => client.$disconnect()))
  await Promise.allSettled(allPools.map(([, pool]) => pool.end()))
}
