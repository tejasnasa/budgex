import { createHmac } from "node:crypto"
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { ACTIVE_WORKSPACE_COOKIE, getActiveContext } from "@/server/context"
import { getDb } from "@/server/db"
import { AppError, NotFoundError } from "@/server/errors"
import { dispatchApiRequest } from "@/server/api/dispatch"
import { assertSameOrigin } from "@/server/api/security"
import { resetRateLimits } from "@/server/api/rate-limit"
import {
  MAX_ATTACHMENT_BYTES,
  uploadAttachment,
} from "@/server/services/attachments"
import { deleteUserAccount } from "@/server/services/account"
import { deleteDemoWorkspace, startDemoWorkspace } from "@/server/services/demo"
import { deletePasskey, listPasskeys } from "@/server/services/profile"
import { createTransaction } from "@/server/services/transactions"
import { listUserWorkspaces } from "@/server/services/workspaces"

import {
  authRequest,
  createTestUser,
  loginTestUser,
  readCookieHeader,
  setupTestDatabase,
  type TestDatabase,
} from "./helpers/database"

let db: TestDatabase

beforeAll(async () => {
  db = await setupTestDatabase()
})

afterAll(async () => {
  await db?.cleanup()
})

function base32Decode(value: string): Buffer {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  let bits = 0
  let current = 0
  const bytes: number[] = []
  for (const char of value.replace(/=+$/g, "").toUpperCase()) {
    const index = alphabet.indexOf(char)
    if (index < 0) throw new Error(`Invalid base32 character: ${char}`)
    current = (current << 5) | index
    bits += 5
    if (bits >= 8) {
      bytes.push((current >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

function totpCode(secret: string, time = Date.now()): string {
  const counter = BigInt(Math.floor(time / 1000 / 30))
  const buffer = Buffer.alloc(8)
  buffer.writeBigUInt64BE(counter)
  const digest = createHmac("sha1", base32Decode(secret))
    .update(buffer)
    .digest()
  const offset = digest[digest.length - 1]! & 0x0f
  const binary =
    ((digest[offset]! & 0x7f) << 24) |
    ((digest[offset + 1]! & 0xff) << 16) |
    ((digest[offset + 2]! & 0xff) << 8) |
    (digest[offset + 3]! & 0xff)
  return String(binary % 1_000_000).padStart(6, "0")
}

async function cashAccount(workspaceId: string) {
  return getDb().financialAccount.findFirstOrThrow({
    where: { workspaceId, name: "Cash" },
  })
}

async function foodCategory(workspaceId: string) {
  return getDb().category.findFirstOrThrow({
    where: { workspaceId, name: "Food" },
  })
}

describe("demo workspace", () => {
  it("creates a separate marked sample workspace and deletes it cleanly", async () => {
    const user = await createTestUser({ name: "Sample Tester" })
    const login = await loginTestUser(user.email, user.password)
    expect(login.status).toBe(200)

    const personalTransactionsBefore = await getDb().transaction.count({
      where: { workspaceId: user.workspace.id },
    })

    const started = await startDemoWorkspace(user.ctx)
    expect(started.created).toBe(true)
    expect(started.workspaceId).not.toBe(user.workspace.id)

    const demo = await getDb().workspace.findUniqueOrThrow({
      where: { id: started.workspaceId },
    })
    expect(demo.isDemo).toBe(true)
    expect(demo.onboardingCompletedAt).not.toBeNull()

    const demoTransactionCount = await getDb().transaction.count({
      where: { workspaceId: demo.id },
    })
    const demoBudgetCount = await getDb().budget.count({
      where: { workspaceId: demo.id },
    })
    const demoGoalCount = await getDb().goal.count({
      where: { workspaceId: demo.id },
    })
    expect(demoTransactionCount).toBeGreaterThan(0)
    expect(demoBudgetCount).toBeGreaterThan(0)
    expect(demoGoalCount).toBeGreaterThan(0)

    expect(
      await getDb().transaction.count({
        where: { workspaceId: user.workspace.id },
      })
    ).toBe(personalTransactionsBefore)

    const workspaces = await listUserWorkspaces(user.user.id)
    expect(workspaces.map((workspace) => workspace.id)).toEqual([
      user.workspace.id,
      demo.id,
    ])
    expect(
      workspaces.find((workspace) => workspace.id === demo.id)?.isDemo
    ).toBe(true)

    const headers = new Headers({
      cookie: `${login.cookie}; ${ACTIVE_WORKSPACE_COOKIE}=${demo.id}`,
    })
    const activeDemo = await getActiveContext(headers)
    expect(activeDemo?.workspace.id).toBe(demo.id)
    expect(activeDemo?.workspace.isDemo).toBe(true)

    const activePersonal = await getActiveContext(
      new Headers({
        cookie: `${login.cookie}; ${ACTIVE_WORKSPACE_COOKIE}=${user.workspace.id}`,
      })
    )
    expect(activePersonal?.workspace.id).toBe(user.workspace.id)
    expect(activePersonal?.workspace.isDemo).toBe(false)

    const deleted = await deleteDemoWorkspace({
      userId: user.user.id,
      workspaceId: demo.id,
      role: "OWNER",
    })
    expect(deleted).toEqual({
      deleted: true,
      fallbackWorkspaceId: user.workspace.id,
    })
    expect(
      await getDb().workspace.findUnique({ where: { id: demo.id } })
    ).toBeNull()
    expect(
      await getDb().transaction.count({ where: { workspaceId: demo.id } })
    ).toBe(0)
    expect(
      await getDb().workspace.findUnique({ where: { id: user.workspace.id } })
    ).not.toBeNull()

    const restarted = await startDemoWorkspace(user.ctx)
    expect(restarted.created).toBe(true)
    expect(restarted.workspaceId).not.toBe(demo.id)
    const existingAgain = await startDemoWorkspace(user.ctx)
    expect(existingAgain).toEqual({
      workspaceId: restarted.workspaceId,
      created: false,
    })
    await deleteDemoWorkspace({
      userId: user.user.id,
      workspaceId: restarted.workspaceId,
      role: "OWNER",
    })
  })

  it("refuses to delete a demo workspace through a personal workspace context", async () => {
    const user = await createTestUser()
    await expect(deleteDemoWorkspace(user.ctx)).rejects.toBeInstanceOf(AppError)
  })
})

describe("account deletion cleanup", () => {
  it("removes user rows, workspaces and stored receipt files", async () => {
    const user = await createTestUser({ name: "Delete Me" })
    const account = await cashAccount(user.workspace.id)
    const category = await foodCategory(user.workspace.id)
    const transaction = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(2500),
      date: "2027-01-01",
      note: "Receipt test",
      splits: [{ categoryId: category.id, amount: BigInt(2500) }],
    })
    const png = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00,
    ])
    const attachment = await uploadAttachment(user.ctx, {
      transactionId: transaction.id,
      fileName: "receipt.png",
      mimeType: "image/png",
      bytes: png,
    })
    const record = await getDb().attachment.findUniqueOrThrow({
      where: { id: attachment.id },
    })
    const filePath = join(process.env.RECEIPTS_DIR!, record.storageKey)
    expect(existsSync(filePath)).toBe(true)

    await deleteUserAccount(user.ctx, "DELETE")

    expect(
      await getDb().user.findUnique({ where: { id: user.user.id } })
    ).toBeNull()
    expect(
      await getDb().workspace.findUnique({ where: { id: user.workspace.id } })
    ).toBeNull()
    expect(
      await getDb().transaction.count({ where: { id: transaction.id } })
    ).toBe(0)
    expect(
      await getDb().attachment.count({ where: { id: attachment.id } })
    ).toBe(0)
    expect(existsSync(filePath)).toBe(false)
    const remainingFiles = existsSync(process.env.RECEIPTS_DIR!)
      ? readdirSync(process.env.RECEIPTS_DIR!)
      : []
    expect(remainingFiles).toEqual([])
  })
})

describe("security hardening", () => {
  it("blocks cross-site cookie-authenticated mutations", async () => {
    const user = await createTestUser()
    const login = await loginTestUser(user.email, user.password)
    expect(login.status).toBe(200)

    const crossSite = new Request("http://localhost:3000/api/v1/accounts", {
      method: "POST",
      headers: {
        origin: "https://evil.example",
        cookie: login.cookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        name: "Injected",
        type: "CASH",
        currency: "INR",
      }),
    })
    const response = await dispatchApiRequest(crossSite, ["accounts"])
    expect(response.status).toBe(403)
    expect(
      await getDb().financialAccount.count({
        where: { workspaceId: user.workspace.id, name: "Injected" },
      })
    ).toBe(0)

    const fetchSite = new Request("http://localhost:3000/api/v1/accounts", {
      method: "POST",
      headers: {
        "sec-fetch-site": "cross-site",
        cookie: login.cookie,
        "content-type": "application/json",
      },
      body: "{}",
    })
    const fetchSiteResponse = await dispatchApiRequest(fetchSite, ["accounts"])
    expect(fetchSiteResponse.status).toBe(403)

    const sameOrigin = new Request("http://localhost:3000/api/v1/accounts", {
      method: "POST",
      headers: {
        origin: "http://localhost:3000",
        cookie: login.cookie,
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "Allowed", type: "CASH", currency: "INR" }),
    })
    expect(() => assertSameOrigin(sameOrigin)).not.toThrow()
    const allowedResponse = await dispatchApiRequest(sameOrigin, ["accounts"])
    expect(allowedResponse.status).toBe(201)
  })

  it("validates receipt file contents, size and deletes stale files", async () => {
    const user = await createTestUser()
    const account = await cashAccount(user.workspace.id)
    const category = await foodCategory(user.workspace.id)
    const transaction = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(3000),
      date: "2027-01-01",
      splits: [{ categoryId: category.id, amount: BigInt(3000) }],
    })

    await expect(
      uploadAttachment(user.ctx, {
        transactionId: transaction.id,
        fileName: "fake.png",
        mimeType: "image/png",
        bytes: new Uint8Array([1, 2, 3, 4]),
      })
    ).rejects.toBeInstanceOf(AppError)

    await expect(
      uploadAttachment(user.ctx, {
        transactionId: transaction.id,
        fileName: "huge.png",
        mimeType: "image/png",
        bytes: new Uint8Array(MAX_ATTACHMENT_BYTES + 1),
      })
    ).rejects.toBeInstanceOf(AppError)

    expect(
      await getDb().attachment.count({
        where: { workspaceId: user.workspace.id },
      })
    ).toBe(0)
  })

  it("rate-limits mutations after the burst allowance is exhausted", async () => {
    resetRateLimits()
    const user = await createTestUser()
    const login = await loginTestUser(user.email, user.password)
    expect(login.status).toBe(200)
    const request = () =>
      new Request("http://localhost:3000/api/v1/accounts", {
        method: "POST",
        headers: {
          origin: "http://localhost:3000",
          cookie: login.cookie,
          "content-type": "application/json",
        },
        body: JSON.stringify({
          name: `Account ${Math.random()}`,
          type: "CASH",
          currency: "INR",
        }),
      })
    for (let index = 0; index < 300; index += 1) {
      const response = await dispatchApiRequest(request(), ["accounts"])
      expect([201, 400]).toContain(response.status)
    }
    const limited = await dispatchApiRequest(request(), ["accounts"])
    expect(limited.status).toBe(429)
    resetRateLimits()
  })
})

describe("two-factor and passkeys", () => {
  it("enables TOTP, requires it at sign-in and accepts a backup code", async () => {
    const user = await createTestUser()
    const login = await loginTestUser(user.email, user.password)
    expect(login.status).toBe(200)

    const enable = await authRequest(
      "/two-factor/enable",
      {
        method: "POST",
        body: JSON.stringify({ password: user.password, method: "totp" }),
      },
      { cookie: login.cookie }
    )
    expect(enable.status).toBe(200)
    const enabled = (await enable.json()) as {
      method: string
      totpURI: string
      backupCodes: string[]
    }
    expect(enabled.method).toBe("totp")
    expect(enabled.backupCodes).toHaveLength(10)
    const secret = new URL(enabled.totpURI).searchParams.get("secret")
    expect(secret).toBeTruthy()

    const confirm = await authRequest(
      "/two-factor/verify-totp",
      {
        method: "POST",
        body: JSON.stringify({ code: totpCode(secret!) }),
      },
      { cookie: login.cookie }
    )
    expect(confirm.status).toBe(200)
    expect(
      (await getDb().user.findUniqueOrThrow({ where: { id: user.user.id } }))
        .twoFactorEnabled
    ).toBe(true)

    const pending = await loginTestUser(user.email, user.password)
    expect(pending.status).toBe(200)
    expect(pending.body).toMatchObject({ twoFactorRedirect: true })
    expect(pending.cookie).not.toMatch(/better-auth\.session_token=[^;]+/)

    const verify = await authRequest(
      "/two-factor/verify-backup-code",
      {
        method: "POST",
        body: JSON.stringify({ code: enabled.backupCodes[0] }),
      },
      { cookie: pending.cookie }
    )
    expect(verify.status).toBe(200)
    const sessionCookie = readCookieHeader(verify)
    expect(sessionCookie).toContain("better-auth.session_token")
    const session = await authRequest(
      "/get-session",
      {},
      { cookie: sessionCookie }
    )
    expect(session.status).toBe(200)

    const disable = await authRequest(
      "/two-factor/disable",
      {
        method: "POST",
        body: JSON.stringify({ password: user.password }),
      },
      { cookie: sessionCookie }
    )
    expect(disable.status).toBe(200)
    expect(
      (await getDb().user.findUniqueOrThrow({ where: { id: user.user.id } }))
        .twoFactorEnabled
    ).toBe(false)
  })

  it("lists and deletes only the signed-in user's passkeys", async () => {
    const user = await createTestUser()
    const other = await createTestUser()
    const login = await loginTestUser(user.email, user.password)
    expect(login.status).toBe(200)

    const listed = await authRequest(
      "/passkey/list-user-passkeys",
      { method: "GET" },
      { cookie: login.cookie }
    )
    expect(listed.status).toBe(200)

    const passkey = await getDb().passkey.create({
      data: {
        userId: user.user.id,
        publicKey: "test-public-key",
        credentialID: `credential-${user.user.id}`,
        deviceType: "platform",
      },
    })
    const passkeys = await listPasskeys(user.ctx)
    expect(passkeys).toHaveLength(1)
    expect(passkeys[0]!.id).toBe(passkey.id)

    await expect(deletePasskey(other.ctx, passkey.id)).rejects.toBeInstanceOf(
      NotFoundError
    )
    await expect(deletePasskey(user.ctx, passkey.id)).resolves.toEqual({
      id: passkey.id,
      deleted: true,
    })
    expect(await listPasskeys(user.ctx)).toHaveLength(0)
  })
})
