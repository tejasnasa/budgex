import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { dispatchApiRequest } from "@/server/api/dispatch"
import { API_ROUTES, type ApiRoute } from "@/server/api/routes"
import { getDb } from "@/server/db"
import { createTransaction } from "@/server/services/transactions"

import {
  createTestUser,
  loginTestUser,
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

interface Fixtures {
  accountId: string
  categoryId: string
  groupId: string
  transactionId: string
  sessionId: string
  savedViewId: string
  budgetId: string
  goalId: string
  recurringId: string
  occurrenceId: string
  subscriptionId: string
  debtId: string
}

async function buildFixtures() {
  const a = await createTestUser({ name: "User A" })
  const b = await createTestUser({ name: "User B" })

  const aLogin = await loginTestUser(a.email, a.password)
  const bLogin = await loginTestUser(b.email, b.password)
  expect(aLogin.status).toBe(200)
  expect(bLogin.status).toBe(200)

  const prisma = getDb()
  const bAccount = await prisma.financialAccount.findFirstOrThrow({
    where: { workspaceId: b.workspace.id, name: "Cash" },
  })
  const bCategories = await prisma.category.findMany({
    where: { workspaceId: b.workspace.id },
  })
  const bCategory = bCategories.find((category) => category.name === "Food")!
  const bGroup = await prisma.categoryGroup.findFirstOrThrow({
    where: { workspaceId: b.workspace.id },
  })
  const bTransaction = await createTransaction(b.ctx, {
    accountId: bAccount.id,
    type: "EXPENSE",
    amount: BigInt(2500),
    date: "2026-12-15",
    note: "Private dinner",
    splits: [{ categoryId: bCategory.id, amount: BigInt(2500) }],
  })
  const bSavedView = await prisma.savedView.create({
    data: {
      workspaceId: b.workspace.id,
      name: "Private view",
      filters: { search: "dinner" },
    },
  })
  const bBudget = await prisma.budget.create({
    data: {
      workspaceId: b.workspace.id,
      categoryId: bCategory.id,
      month: new Date("2026-12-01T00:00:00.000Z"),
      limit: BigInt(50000),
      rollover: false,
    },
  })
  const bGoal = await prisma.goal.create({
    data: {
      workspaceId: b.workspace.id,
      name: "Private goal",
      currency: "INR",
      targetAmount: BigInt(100000),
    },
  })
  const bRecurring = await prisma.recurringRule.create({
    data: {
      workspaceId: b.workspace.id,
      accountId: bAccount.id,
      categoryId: bCategory.id,
      name: "Private rent",
      amount: BigInt(200000),
      currency: "INR",
      frequency: "MONTHLY",
      anchorDate: new Date("2026-12-01T00:00:00.000Z"),
    },
  })
  const bOccurrence = await prisma.recurringOccurrence.create({
    data: {
      ruleId: bRecurring.id,
      dueDate: new Date("2026-12-01T00:00:00.000Z"),
      amount: BigInt(200000),
      status: "DUE",
    },
  })
  const bSubscription = await prisma.subscription.create({
    data: {
      workspaceId: b.workspace.id,
      payeeName: "Private Stream",
      currency: "INR",
      amount: BigInt(49900),
      frequency: "MONTHLY",
    },
  })
  const bDebt = await prisma.debt.create({
    data: {
      workspaceId: b.workspace.id,
      name: "Private card",
      currency: "INR",
      balance: BigInt(500000),
      aprBps: 2400,
      minimumPayment: BigInt(25000),
    },
  })
  const bSessions = await prisma.session.findMany({
    where: { userId: b.user.id },
  })
  const bSession = bSessions[0]!
  const aSessions = await prisma.session.findMany({
    where: { userId: a.user.id },
  })

  return {
    a,
    b,
    aCookie: aLogin.cookie,
    bCookie: bLogin.cookie,
    aSessionId: aSessions[0]!.id,
    fixtures: {
      accountId: bAccount.id,
      categoryId: bCategory.id,
      groupId: bGroup.id,
      transactionId: bTransaction.id,
      sessionId: bSession.id,
      savedViewId: bSavedView.id,
      budgetId: bBudget.id,
      goalId: bGoal.id,
      recurringId: bRecurring.id,
      occurrenceId: bOccurrence.id,
      subscriptionId: bSubscription.id,
      debtId: bDebt.id,
    } satisfies Fixtures,
  }
}

function findRoute(method: string, path: string): ApiRoute<unknown> {
  const route = API_ROUTES.find(
    (candidate) => candidate.method === method && candidate.path === path
  )
  if (!route) throw new Error(`Missing API route: ${method} ${path}`)
  return route
}

function concretePath(route: ApiRoute<unknown>, id = "missing-id"): string {
  return route.path.replace(":id", encodeURIComponent(id))
}

function callRoute(
  route: ApiRoute<unknown>,
  options: {
    cookie?: string
    id?: string
    body?: unknown
    rawBody?: string
  } = {}
): Promise<Response> {
  const path = concretePath(route, options.id)
  const segments = path.split("/").filter(Boolean)
  const headers = new Headers()
  if (options.cookie) headers.set("cookie", options.cookie)
  let body: string | undefined
  if (options.rawBody !== undefined) {
    headers.set("content-type", "application/json")
    body = options.rawBody
  } else if (options.body !== undefined) {
    headers.set("content-type", "application/json")
    body = JSON.stringify(options.body)
  }
  return dispatchApiRequest(
    new Request(`http://localhost:3000/api/v1${path}`, {
      method: route.method,
      headers,
      body,
    }),
    segments
  )
}

describe("API access and isolation", () => {
  it("rejects every API route without a session", async () => {
    expect(API_ROUTES.length).toBeGreaterThan(0)
    for (const route of API_ROUTES) {
      const response = await callRoute(route, {
        body:
          route.method === "GET" || route.method === "DELETE" ? undefined : {},
      })
      expect(response.status, `${route.method} ${route.path}`).toBe(401)
      const payload = (await response.json()) as {
        error: { code: string }
      }
      expect(payload.error.code).toBe("UNAUTHORIZED")
    }
  })

  it("returns not found for reads, changes and deletes through every :id route", async () => {
    const context = await buildFixtures()
    const { fixtures } = context
    const resourceIds: Record<string, string> = {
      account: fixtures.accountId,
      category: fixtures.categoryId,
      transaction: fixtures.transactionId,
      session: fixtures.sessionId,
      savedView: fixtures.savedViewId,
      budget: fixtures.budgetId,
      goal: fixtures.goalId,
      recurring: fixtures.recurringId,
      occurrence: fixtures.occurrenceId,
      subscription: fixtures.subscriptionId,
      debt: fixtures.debtId,
    }

    const idRoutes = API_ROUTES.filter((route) => route.path.includes(":id"))
    expect(idRoutes.length).toBeGreaterThanOrEqual(8)

    for (const route of idRoutes) {
      const resource = route.access.resource
      expect(resource, `${route.method} ${route.path}`).toBeTruthy()
      const id = resourceIds[resource!]
      expect(id, `fixture for ${resource}`).toBeTruthy()
      const response = await callRoute(route, {
        cookie: context.aCookie,
        id,
        body: route.probeBody,
      })
      expect(response.status, `${route.method} ${route.path}`).toBe(404)
      const payload = (await response.json()) as { error: { code: string } }
      expect(payload.error.code).toBe("NOT_FOUND")
    }

    const prisma = getDb()
    const bAccount = await prisma.financialAccount.findUniqueOrThrow({
      where: { id: fixtures.accountId },
    })
    expect(bAccount.archivedAt).toBeNull()
    expect(bAccount.name).toBe("Cash")
    const bCategory = await prisma.category.findUniqueOrThrow({
      where: { id: fixtures.categoryId },
    })
    expect(bCategory.archivedAt).toBeNull()
    expect(bCategory.name).toBe("Food")
    const bTransaction = await prisma.transaction.findUniqueOrThrow({
      where: { id: fixtures.transactionId },
    })
    expect(bTransaction.deletedAt).toBeNull()
    expect(bTransaction.note).toBe("Private dinner")
    expect(
      await prisma.session.findUnique({ where: { id: fixtures.sessionId } })
    ).not.toBeNull()
  })

  it("never lists another user's or workspace's records on collection reads", async () => {
    const context = await buildFixtures()
    const { fixtures } = context
    const privateValues = [
      fixtures.accountId,
      fixtures.categoryId,
      fixtures.groupId,
      fixtures.transactionId,
      fixtures.sessionId,
      context.b.user.id,
      context.b.workspace.id,
      context.b.email,
    ]

    const collectionGets = API_ROUTES.filter(
      (route) => route.method === "GET" && !route.path.includes(":id")
    )
    expect(collectionGets.length).toBeGreaterThanOrEqual(6)

    for (const route of collectionGets) {
      const response = await callRoute(route, { cookie: context.aCookie })
      expect(response.status, `${route.method} ${route.path}`).toBe(200)
      const text = await response.text()
      for (const value of privateValues) {
        expect(text, `${route.method} ${route.path}`).not.toContain(value)
      }
    }
  })

  it("keeps profile and workspace updates on the caller's own records", async () => {
    const context = await buildFixtures()
    const prisma = getDb()

    const profileUpdate = findRoute("PATCH", "/me")
    const profileResponse = await callRoute(profileUpdate, {
      cookie: context.aCookie,
      body: { name: "Renamed A" },
    })
    expect(profileResponse.status).toBe(200)
    expect(
      (
        await prisma.user.findUniqueOrThrow({
          where: { id: context.a.user.id },
        })
      ).name
    ).toBe("Renamed A")
    expect(
      (
        await prisma.user.findUniqueOrThrow({
          where: { id: context.b.user.id },
        })
      ).name
    ).toBe("User B")

    const workspaceUpdate = findRoute("PATCH", "/workspace")
    const workspaceResponse = await callRoute(workspaceUpdate, {
      cookie: context.aCookie,
      body: { name: "A private workspace" },
    })
    expect(workspaceResponse.status).toBe(200)
    expect(
      (
        await prisma.workspace.findUniqueOrThrow({
          where: { id: context.a.workspace.id },
        })
      ).name
    ).toBe("A private workspace")
    expect(
      (
        await prisma.workspace.findUniqueOrThrow({
          where: { id: context.b.workspace.id },
        })
      ).name
    ).toBe("User B's ledger")
  })

  it("returns not found when a create body references another workspace's records", async () => {
    const context = await buildFixtures()
    const prisma = getDb()
    const foreignCreateRoutes = API_ROUTES.filter(
      (route) => route.method === "POST" && route.foreignBody
    )
    expect(foreignCreateRoutes.length).toBeGreaterThanOrEqual(2)

    const aCategoryCount = await prisma.category.count({
      where: { workspaceId: context.a.workspace.id },
    })
    const aTransactionCount = await prisma.transaction.count({
      where: { workspaceId: context.a.workspace.id },
    })

    for (const route of foreignCreateRoutes) {
      const response = await callRoute(route, {
        cookie: context.aCookie,
        body: route.foreignBody!(context.fixtures),
      })
      expect(response.status, `${route.method} ${route.path}`).toBe(404)
      const payload = (await response.json()) as { error: { code: string } }
      expect(payload.error.code).toBe("NOT_FOUND")
    }

    expect(
      await prisma.category.count({
        where: { workspaceId: context.a.workspace.id },
      })
    ).toBe(aCategoryCount)
    expect(
      await prisma.transaction.count({
        where: { workspaceId: context.a.workspace.id },
      })
    ).toBe(aTransactionCount)
  })

  it("serializes API amounts at the boundary and returns structured errors", async () => {
    const context = await buildFixtures()
    const createAccountRoute = findRoute("POST", "/accounts")
    const created = await callRoute(createAccountRoute, {
      cookie: context.aCookie,
      body: {
        name: "API bank",
        type: "BANK",
        openingBalance: 123456,
      },
    })
    expect(created.status).toBe(201)
    const createdBody = (await created.json()) as {
      account: { workspaceId: string; openingBalance: number }
    }
    expect(createdBody.account.workspaceId).toBe(context.a.workspace.id)
    expect(createdBody.account.openingBalance).toBe(123456)

    const malformed = await callRoute(createAccountRoute, {
      cookie: context.aCookie,
      rawBody: "{bad json",
    })
    expect(malformed.status).toBe(400)
    expect(await malformed.json()).toMatchObject({
      error: { code: "VALIDATION_ERROR", fields: { form: expect.any(String) } },
    })

    const invalid = await callRoute(createAccountRoute, {
      cookie: context.aCookie,
      body: { name: "", type: "NOT_A_TYPE" },
    })
    expect(invalid.status).toBe(400)
    expect(await invalid.json()).toMatchObject({
      error: {
        code: "VALIDATION_ERROR",
        fields: { name: expect.any(String), type: expect.any(String) },
      },
    })

    const unknown = await dispatchApiRequest(
      new Request("http://localhost:3000/api/v1/nope"),
      ["nope"]
    )
    expect(unknown.status).toBe(404)
    expect(await unknown.json()).toMatchObject({
      error: { code: "NOT_FOUND" },
    })
  })
})
