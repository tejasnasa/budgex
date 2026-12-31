import { PrismaPg } from "@prisma/adapter-pg"

import { PrismaClient } from "@/generated/prisma/client"
import { getEnv } from "./env"

const globalForDb = globalThis as unknown as {
  __budgexPrisma?: Map<string, PrismaClient>
}

function clients(): Map<string, PrismaClient> {
  globalForDb.__budgexPrisma ??= new Map()
  return globalForDb.__budgexPrisma
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"])

export function pgPoolConfig(url: string): {
  connectionString: string
  ssl?: { rejectUnauthorized: false }
} {
  try {
    const parsed = new URL(url)
    const sslMode = parsed.searchParams.get("sslmode")
    if (sslMode === "disable") return { connectionString: url }
    if (sslMode || !LOCAL_HOSTS.has(parsed.hostname)) {
      return {
        connectionString: url,
        ssl: { rejectUnauthorized: false },
      }
    }
  } catch {
    // Fall back to the raw connection string.
  }
  return { connectionString: url }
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

  const client = new PrismaClient({
    adapter: new PrismaPg(
      pgPoolConfig(url),
      schema ? { schema } : undefined
    ),
  })
  clients().set(url, client)
  return client
}

export async function disconnectDb(): Promise<void> {
  const all = Array.from(clients().entries())
  clients().clear()
  await Promise.allSettled(all.map(([, client]) => client.$disconnect()))
}
