import { randomBytes } from "node:crypto"
import { mkdir, readdir, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

import { Client } from "pg"

import { resetAuthCache, getAuth } from "@/server/auth"
import { disconnectDb, getDb, pgPoolConfig } from "@/server/db"
import { getEnv, resetEnvCache } from "@/server/env"

export interface OutboxEmail {
  id: string
  to: string
  subject: string
  html: string
  text: string
  createdAt: string
}

export interface TestDatabase {
  schema: string
  url: string
  outboxDir: string
  cleanup: () => Promise<void>
  readOutbox: () => Promise<OutboxEmail[]>
  clearOutbox: () => Promise<void>
}

function baseDatabaseUrl(): string {
  const explicit = process.env.TEST_DATABASE_URL
  if (explicit) return explicit
  return getEnv().DATABASE_URL
}

function urlWithSchema(base: string, schema: string): string {
  const url = new URL(base)
  url.searchParams.set("schema", schema)
  return url.toString()
}

function urlWithoutSchema(base: string): string {
  const url = new URL(base)
  url.searchParams.delete("schema")
  return url.toString()
}

/**
 * Creates one isolated PostgreSQL schema for a test file, applies the committed
 * migrations to it, and points the app's environment at that schema.
 */
export async function setupTestDatabase(): Promise<TestDatabase> {
  if (!process.env.SESSION_SECRET) {
    process.env.SESSION_SECRET = "test-session-secret-at-least-32-characters"
  }
  process.env.BETTER_AUTH_URL = "http://localhost:3000"
  // Integration tests use the deterministic outbox, never a live provider.
  delete process.env.RESEND_API_KEY
  ;(process.env as Record<string, string | undefined>).NODE_ENV = "test"

  const base = baseDatabaseUrl()
  const schema = `budgex_test_${randomBytes(8).toString("hex")}`
  const admin = new Client(pgPoolConfig(urlWithoutSchema(base)))
  await admin.connect()

  try {
    await admin.query(`CREATE SCHEMA "${schema}"`)
    await admin.query(`SET search_path TO "${schema}"`)

    const migrationsRoot = resolve(process.cwd(), "prisma/migrations")
    const entries = await readdir(migrationsRoot, { withFileTypes: true })
    const dirs = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
    for (const dir of dirs) {
      const sql = await readFile(
        join(migrationsRoot, dir, "migration.sql"),
        "utf8"
      )
      await admin.query(sql.replace(/^\uFEFF/, ""))
    }
  } catch (error) {
    await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
    await admin.end()
    throw error
  }
  await admin.end()

  const url = urlWithSchema(base, schema)
  const outboxDir = join(tmpdir(), `budgex-mail-${schema}`)
  await mkdir(outboxDir, { recursive: true })

  process.env.DATABASE_URL = url
  process.env.EMAIL_OUTBOX_DIR = outboxDir
  process.env.RECEIPTS_DIR = join(outboxDir, "receipts")
  resetEnvCache()
  resetAuthCache()
  await disconnectDb()

  async function readOutbox(): Promise<OutboxEmail[]> {
    let files: string[] = []
    try {
      files = (await readdir(outboxDir)).filter((file) =>
        file.endsWith(".json")
      )
    } catch {
      return []
    }
    const emails = await Promise.all(
      files.map(async (file) => {
        const raw = await readFile(join(outboxDir, file), "utf8")
        return JSON.parse(raw) as OutboxEmail
      })
    )
    return emails.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  }

  async function clearOutbox(): Promise<void> {
    let files: string[] = []
    try {
      files = await readdir(outboxDir)
    } catch {
      return
    }
    await Promise.all(
      files.map((file) => rm(join(outboxDir, file), { force: true }))
    )
  }

  async function cleanup(): Promise<void> {
    await disconnectDb()
    resetAuthCache()
    const client = new Client(pgPoolConfig(urlWithoutSchema(base)))
    await client.connect()
    try {
      await client.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
    } finally {
      await client.end()
    }
    await rm(outboxDir, { recursive: true, force: true })
  }

  return { schema, url, outboxDir, cleanup, readOutbox, clearOutbox }
}

let ipCounter = 10

export function testIp(): string {
  ipCounter += 1
  return `203.0.113.${(ipCounter % 240) + 1}`
}

export function authBaseUrl(): string {
  return getEnv().BETTER_AUTH_URL ?? "http://localhost:3000"
}

export function authRequest(
  path: string,
  init: RequestInit = {},
  options: { cookie?: string; ip?: string } = {}
): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set("origin", authBaseUrl())
  headers.set("x-forwarded-for", options.ip ?? testIp())
  if (options.cookie) headers.set("cookie", options.cookie)
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json")
  }
  return getAuth().handler(
    new Request(`${authBaseUrl()}/api/auth${path}`, {
      ...init,
      headers,
    })
  )
}

export function readCookieHeader(response: Response): string {
  const setCookies: string[] =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [response.headers.get("set-cookie")].filter((value): value is string =>
          Boolean(value)
        )
  return setCookies
    .flatMap((value) => value.split(/,(?=\s*[A-Za-z0-9_-]+=)/))
    .map((value) => value.split(";")[0]?.trim())
    .filter(Boolean)
    .join("; ")
}

export async function createTestUser(
  options: {
    name?: string
    email?: string
    password?: string
    verified?: boolean
  } = {}
) {
  const { signUpWithEmail } = await import("@/features/auth/service")
  const name = options.name ?? "Test User"
  const email =
    options.email ?? `user-${randomBytes(5).toString("hex")}@example.com`
  const password = options.password ?? "TestPass!234"

  const signup = await signUpWithEmail({ name, email, password })
  if (!signup.ok) {
    throw new Error(`Could not create test user: ${signup.message}`)
  }

  const db = getDb()
  const user = await db.user.findUniqueOrThrow({ where: { email } })
  if (options.verified !== false) {
    await db.user.update({
      where: { id: user.id },
      data: { emailVerified: true },
    })
  }
  const member = await db.member.findFirstOrThrow({
    where: { userId: user.id },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  })

  return {
    user: { ...user, emailVerified: options.verified !== false },
    workspace: member.workspace,
    ctx: {
      userId: user.id,
      workspaceId: member.workspaceId,
      role: member.role,
    },
    email,
    password,
    name,
  }
}

export async function loginTestUser(
  email: string,
  password: string,
  ip?: string
) {
  const response = await authRequest(
    "/sign-in/email",
    {
      method: "POST",
      body: JSON.stringify({ email, password, rememberMe: true }),
    },
    { ip }
  )
  const body = (await response.json().catch(() => null)) as unknown
  return {
    response,
    status: response.status,
    body,
    cookie: readCookieHeader(response),
  }
}

export function extractUrl(text: string): string {
  const match = text.match(/https?:\/\/\S+/)
  if (!match) throw new Error(`No URL found in email text: ${text}`)
  return match[0].replace(/[),.]+$/, "")
}
