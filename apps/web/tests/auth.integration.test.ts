import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest"

import { signUpWithEmail } from "@/features/auth/service"
import { getAuth } from "@/server/auth"
import { getDb } from "@/server/db"

import {
  authBaseUrl,
  authRequest,
  createTestUser,
  extractUrl,
  loginTestUser,
  readCookieHeader,
  setupTestDatabase,
  testIp,
  type TestDatabase,
} from "./helpers/database"

let db: TestDatabase

beforeAll(async () => {
  db = await setupTestDatabase()
})

afterAll(async () => {
  await db?.cleanup()
})

beforeEach(async () => {
  await db.clearOutbox()
})

describe("auth lifecycle", () => {
  it("signs up, provisions one workspace, verifies, signs in and signs out", async () => {
    const email = "new-ledger@example.com"
    const password = "StrongPass!234"

    const signup = await signUpWithEmail({
      name: "New Ledger",
      email,
      password,
    })
    expect(signup).toEqual({ ok: true, email })

    const prisma = getDb()
    const user = await prisma.user.findUniqueOrThrow({ where: { email } })
    expect(user.emailVerified).toBe(false)
    expect(user.name).toBe("New Ledger")

    const membership = await prisma.member.findFirstOrThrow({
      where: { userId: user.id },
      include: {
        workspace: {
          include: {
            financialAccounts: true,
            categoryGroups: { include: { categories: true } },
            categories: true,
          },
        },
      },
    })
    expect(membership.role).toBe("OWNER")
    expect(membership.workspace.name).toBe("New Ledger's ledger")
    expect(membership.workspace.homeCurrency).toBe("INR")
    expect(membership.workspace.financialAccounts).toHaveLength(1)
    expect(membership.workspace.financialAccounts[0]).toMatchObject({
      name: "Cash",
      type: "CASH",
      currency: "INR",
      openingBalance: BigInt(0),
    })
    expect(membership.workspace.categoryGroups).toHaveLength(3)
    expect(membership.workspace.categories).toHaveLength(14)
    expect(
      membership.workspace.categories.find((c) => c.name === "Salary")?.kind
    ).toBe("INCOME")

    const emails = await db.readOutbox()
    const verificationEmail = emails.find(
      (message) =>
        message.to === email &&
        message.subject.includes("Verify your Budgex email")
    )
    expect(verificationEmail).toBeTruthy()
    const verificationUrl = extractUrl(verificationEmail!.text)

    const verifyResponse = await getAuth().handler(
      new Request(verificationUrl, {
        headers: {
          origin: authBaseUrl(),
          "x-forwarded-for": testIp(),
        },
      })
    )
    expect(verifyResponse.status).toBe(302)
    expect(verifyResponse.headers.get("location")).toContain("/verify")
    const sessionCookie = readCookieHeader(verifyResponse)
    expect(sessionCookie).toContain("better-auth.session_token")

    const verifiedUser = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
    })
    expect(verifiedUser.emailVerified).toBe(true)

    const sessionResponse = await authRequest(
      "/get-session",
      {},
      { cookie: sessionCookie }
    )
    expect(sessionResponse.status).toBe(200)
    const sessionBody = (await sessionResponse.json()) as {
      user: { email: string }
    }
    expect(sessionBody.user.email).toBe(email)

    const signOutResponse = await authRequest(
      "/sign-out",
      { method: "POST", body: "{}" },
      { cookie: sessionCookie }
    )
    expect(signOutResponse.status).toBe(200)
    expect(
      await prisma.session.count({ where: { userId: user.id } })
    ).toBe(0)
  })

  it("rejects a duplicate email with a field error and creates no second workspace", async () => {
    const first = await signUpWithEmail({
      name: "First",
      email: "duplicate@example.com",
      password: "StrongPass!234",
    })
    expect(first.ok).toBe(true)

    const workspaceCountBefore = await getDb().workspace.count()
    const duplicate = await signUpWithEmail({
      name: "Second",
      email: "DUPLICATE@example.com",
      password: "AnotherPass!234",
    })

    expect(duplicate).toMatchObject({
      ok: false,
      fields: { email: expect.any(String) },
    })
    if (!duplicate.ok) {
      expect(duplicate.message).toContain("already exists")
    }
    expect(
      await getDb().user.count({ where: { email: "duplicate@example.com" } })
    ).toBe(1)
    expect(await getDb().workspace.count()).toBe(workspaceCountBefore)
  })

  it("blocks unverified sign-in and lets the user request a new verification link", async () => {
    const user = await createTestUser({ verified: false })
    await db.clearOutbox()

    const blocked = await loginTestUser(user.email, user.password)
    expect(blocked.status).toBe(403)

    const resend = await authRequest("/send-verification-email", {
      method: "POST",
      body: JSON.stringify({
        email: user.email,
        callbackURL: "/verify",
      }),
    })
    expect(resend.status).toBe(200)

    const emails = await db.readOutbox()
    expect(
      emails.some(
        (message) =>
          message.to === user.email &&
          message.subject.includes("Verify your Budgex email")
      )
    ).toBe(true)
  })

  it("logs in a verified user, revokes a session on sign-out, and rejects a bad password", async () => {
    const user = await createTestUser()
    const bad = await loginTestUser(user.email, "WrongPass!234")
    expect(bad.status).toBe(401)
    expect(bad.cookie).toBe("")

    const login = await loginTestUser(user.email, user.password)
    expect(login.status).toBe(200)
    expect(login.cookie).toContain("better-auth.session_token")

    const sessions = await getDb().session.count({
      where: { userId: user.user.id },
    })
    expect(sessions).toBe(1)

    const signOut = await authRequest(
      "/sign-out",
      { method: "POST", body: "{}" },
      { cookie: login.cookie }
    )
    expect(signOut.status).toBe(200)
    expect(
      await getDb().session.count({ where: { userId: user.user.id } })
    ).toBe(0)
  })

  it("resets a password from the emailed link and revokes old sessions", async () => {
    const user = await createTestUser()
    const login = await loginTestUser(user.email, user.password)
    expect(login.status).toBe(200)
    await db.clearOutbox()

    const request = await authRequest("/request-password-reset", {
      method: "POST",
      body: JSON.stringify({
        email: user.email,
        redirectTo: `${authBaseUrl()}/reset-password`,
      }),
    })
    expect(request.status).toBe(200)

    const emails = await db.readOutbox()
    const resetEmail = emails.find(
      (message) =>
        message.to === user.email &&
        message.subject.includes("Reset your Budgex password")
    )
    expect(resetEmail).toBeTruthy()
    const resetUrl = extractUrl(resetEmail!.text)

    const linkResponse = await getAuth().handler(
      new Request(resetUrl, {
        headers: {
          origin: authBaseUrl(),
          "x-forwarded-for": testIp(),
        },
      })
    )
    expect(linkResponse.status).toBe(302)
    const location = linkResponse.headers.get("location")
    expect(location).toContain("/reset-password")
    const token = new URL(location!).searchParams.get("token")
    expect(token).toBeTruthy()

    const newPassword = "NewStrongPass!456"
    const reset = await authRequest("/reset-password", {
      method: "POST",
      body: JSON.stringify({ newPassword, token }),
    })
    expect(reset.status).toBe(200)

    expect(
      await getDb().session.count({ where: { userId: user.user.id } })
    ).toBe(0)

    const oldLogin = await loginTestUser(user.email, user.password)
    expect(oldLogin.status).toBe(401)
    const newLogin = await loginTestUser(user.email, newPassword)
    expect(newLogin.status).toBe(200)
    expect(newLogin.cookie).toContain("better-auth.session_token")
  })

  it("slows down repeated sign-in attempts with 429", async () => {
    const user = await createTestUser()
    const ip = "198.51.100.77"
    const statuses: number[] = []
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await authRequest(
        "/sign-in/email",
        {
          method: "POST",
          body: JSON.stringify({
            email: user.email,
            password: "WrongPass!234",
          }),
        },
        { ip }
      )
      statuses.push(response.status)
    }
    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401])
    expect(statuses[5]).toBe(429)
  })
})
