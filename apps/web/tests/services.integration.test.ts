import { afterAll, beforeAll, describe, expect, it } from "vitest"

import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/errors"
import {
  archiveAccount,
  createAccount,
  getAccount,
  listAccounts,
  updateAccount,
} from "@/server/services/accounts"
import {
  archiveCategory,
  createCategory,
  getCategory,
  listCategories,
  updateCategory,
} from "@/server/services/categories"
import {
  getProfile,
  listSessions,
  revokeSession,
  updateProfile,
} from "@/server/services/profile"
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactions,
  parseCalendarDate,
  updateTransaction,
} from "@/server/services/transactions"
import { getWorkspace, updateWorkspace } from "@/server/services/workspaces"
import { getDb } from "@/server/db"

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

async function starterData(user: Awaited<ReturnType<typeof createTestUser>>) {
  const prisma = getDb()
  const account = await prisma.financialAccount.findFirstOrThrow({
    where: { workspaceId: user.workspace.id, name: "Cash" },
  })
  const categories = await prisma.category.findMany({
    where: { workspaceId: user.workspace.id },
  })
  const group = await prisma.categoryGroup.findFirstOrThrow({
    where: { workspaceId: user.workspace.id },
  })
  return {
    account,
    group,
    expenseCategory:
      categories.find((category) => category.name === "Food") ?? categories[0]!,
    incomeCategory: categories.find((category) => category.name === "Salary")!,
    categories,
  }
}

describe("profile service", () => {
  it("reads and updates only the current profile", async () => {
    const user = await createTestUser({ name: "Original Name" })
    const profile = await getProfile(user.ctx)
    expect(profile).toMatchObject({
      id: user.user.id,
      name: "Original Name",
      email: user.email,
      emailVerified: true,
    })

    const updated = await updateProfile(user.ctx, { name: "Updated Name" })
    expect(updated.name).toBe("Updated Name")
    expect(
      (await getDb().user.findUniqueOrThrow({ where: { id: user.user.id } }))
        .name
    ).toBe("Updated Name")
  })

  it("lists sessions and revokes only a session owned by the user", async () => {
    const first = await createTestUser()
    const second = await createTestUser()
    const login = await loginTestUser(first.email, first.password)
    expect(login.status).toBe(200)
    const firstLogin = await loginTestUser(second.email, second.password)

    const sessions = await listSessions(first.ctx)
    expect(sessions.length).toBeGreaterThan(0)
    expect(sessions.every((session) => session.id.length > 0)).toBe(true)

    const secondSessions = await listSessions(second.ctx)
    const foreignSessionId = secondSessions[0]!.id
    await expect(
      revokeSession(first.ctx, foreignSessionId)
    ).rejects.toBeInstanceOf(NotFoundError)

    const ownSessionId = sessions[0]!.id
    await expect(revokeSession(first.ctx, ownSessionId)).resolves.toEqual({
      id: ownSessionId,
      revoked: true,
    })
    await expect(revokeSession(first.ctx, ownSessionId)).rejects.toBeInstanceOf(
      NotFoundError
    )
    expect(firstLogin.status).toBe(200)
  })

  it("returns not found when the profile user no longer exists", async () => {
    await expect(
      getProfile({ userId: "missing-user", workspaceId: "w", role: "OWNER" })
    ).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe("workspace service", () => {
  it("updates workspace settings for an owner", async () => {
    const user = await createTestUser({ name: "Asha" })
    const workspace = await getWorkspace(user.ctx)
    expect(workspace).toMatchObject({
      id: user.workspace.id,
      homeCurrency: "INR",
      timezone: "Asia/Kolkata",
      monthStartDay: 1,
    })

    const updated = await updateWorkspace(user.ctx, {
      name: "Asha household",
      homeCurrency: "USD",
      timezone: "America/New_York",
      monthStartDay: 15,
    })
    expect(updated).toMatchObject({
      name: "Asha household",
      homeCurrency: "USD",
      timezone: "America/New_York",
      monthStartDay: 15,
    })
  })

  it("forbids editors and viewers from changing workspace settings", async () => {
    const user = await createTestUser()
    const prisma = getDb()
    for (const role of ["EDITOR", "VIEWER"] as const) {
      await prisma.member.update({
        where: {
          workspaceId_userId: {
            workspaceId: user.workspace.id,
            userId: user.user.id,
          },
        },
        data: { role },
      })
      await expect(
        updateWorkspace({ ...user.ctx, role }, { name: "Nope" })
      ).rejects.toBeInstanceOf(ForbiddenError)
    }
  })

  it("returns not found for a missing or foreign workspace context", async () => {
    const user = await createTestUser()
    await expect(
      getWorkspace({ ...user.ctx, workspaceId: "missing-workspace" })
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(
      updateWorkspace(
        { ...user.ctx, workspaceId: "missing-workspace" },
        { name: "Missing" }
      )
    ).rejects.toBeInstanceOf(NotFoundError)
  })
})

describe("accounts service", () => {
  it("creates, lists, updates and archives accounts", async () => {
    const user = await createTestUser()
    const initial = await listAccounts(user.ctx)
    expect(initial.map((account) => account.name)).toContain("Cash")

    const bank = await createAccount(user.ctx, {
      name: "Main bank",
      type: "BANK",
      openingBalance: BigInt(125000),
    })
    expect(bank).toMatchObject({
      workspaceId: user.workspace.id,
      name: "Main bank",
      type: "BANK",
      currency: "INR",
      openingBalance: BigInt(125000),
    })
    expect((await listAccounts(user.ctx)).map((a) => a.id)).toContain(bank.id)

    const fetched = await getAccount(user.ctx, bank.id)
    expect(fetched.name).toBe("Main bank")

    const updated = await updateAccount(user.ctx, bank.id, {
      name: "Salary account",
      type: "SAVINGS",
      currency: "usd",
      openingBalance: BigInt(-500),
    })
    expect(updated).toMatchObject({
      name: "Salary account",
      type: "SAVINGS",
      currency: "USD",
      openingBalance: BigInt(-500),
    })

    await expect(
      createAccount(user.ctx, { name: "Salary account", type: "CASH" })
    ).rejects.toMatchObject({
      code: "CONFLICT",
      fields: { name: expect.any(String) },
    } satisfies Partial<ConflictError>)

    const other = await createAccount(user.ctx, {
      name: "Wallet",
      type: "WALLET",
      currency: "EUR",
    })
    await expect(
      updateAccount(user.ctx, other.id, { name: "Salary account" })
    ).rejects.toMatchObject({
      code: "CONFLICT",
      fields: { name: expect.any(String) },
    })

    await expect(archiveAccount(user.ctx, bank.id)).resolves.toEqual({
      id: bank.id,
      archived: true,
    })
    expect((await listAccounts(user.ctx)).map((a) => a.id)).not.toContain(
      bank.id
    )
    await expect(archiveAccount(user.ctx, bank.id)).rejects.toBeInstanceOf(
      NotFoundError
    )
  })

  it("rejects missing accounts and viewer writes", async () => {
    const user = await createTestUser()
    await expect(getAccount(user.ctx, "missing")).rejects.toBeInstanceOf(
      NotFoundError
    )
    await expect(
      updateAccount(user.ctx, "missing", { name: "Nope" })
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(archiveAccount(user.ctx, "missing")).rejects.toBeInstanceOf(
      NotFoundError
    )

    const viewer = { ...user.ctx, role: "VIEWER" as const }
    await expect(
      createAccount(viewer, { name: "Blocked", type: "CASH" })
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      updateAccount(viewer, "missing", { name: "Blocked" })
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(archiveAccount(viewer, "missing")).rejects.toBeInstanceOf(
      ForbiddenError
    )
  })
})

describe("categories service", () => {
  it("creates, lists, updates and archives categories and scopes groups", async () => {
    const user = await createTestUser()
    const { group } = await starterData(user)
    const initial = await listCategories(user.ctx)
    expect(initial).toHaveLength(14)

    const created = await createCategory(user.ctx, {
      name: "Pets",
      kind: "EXPENSE",
      groupId: group.id,
      icon: "other",
      color: "9",
    })
    expect(created).toMatchObject({
      workspaceId: user.workspace.id,
      name: "Pets",
      kind: "EXPENSE",
      groupId: group.id,
    })
    expect((await getCategory(user.ctx, created.id)).name).toBe("Pets")

    await expect(
      createCategory(user.ctx, { name: "Pets", kind: "EXPENSE" })
    ).rejects.toMatchObject({
      code: "CONFLICT",
      fields: { name: expect.any(String) },
    })
    await expect(
      createCategory(user.ctx, {
        name: "Bad group",
        kind: "EXPENSE",
        groupId: "missing-group",
      })
    ).rejects.toBeInstanceOf(NotFoundError)

    const updated = await updateCategory(user.ctx, created.id, {
      name: "Pet care",
      kind: "INCOME",
      groupId: null,
      icon: "gifts",
      color: "3",
    })
    expect(updated).toMatchObject({
      name: "Pet care",
      kind: "INCOME",
      groupId: null,
      icon: "gifts",
      color: "3",
    })

    await expect(
      updateCategory(user.ctx, created.id, {
        groupId: "missing-group",
      })
    ).rejects.toBeInstanceOf(NotFoundError)

    const second = await createCategory(user.ctx, {
      name: "Garden",
      kind: "EXPENSE",
    })
    await expect(
      updateCategory(user.ctx, second.id, { name: "Pet care" })
    ).rejects.toBeInstanceOf(ConflictError)

    await expect(archiveCategory(user.ctx, created.id)).resolves.toEqual({
      id: created.id,
      archived: true,
    })
    expect((await listCategories(user.ctx)).map((c) => c.id)).not.toContain(
      created.id
    )
    await expect(archiveCategory(user.ctx, created.id)).rejects.toBeInstanceOf(
      NotFoundError
    )
  })

  it("rejects missing categories and viewer writes", async () => {
    const user = await createTestUser()
    await expect(getCategory(user.ctx, "missing")).rejects.toBeInstanceOf(
      NotFoundError
    )
    await expect(
      updateCategory(user.ctx, "missing", { name: "Nope" })
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(archiveCategory(user.ctx, "missing")).rejects.toBeInstanceOf(
      NotFoundError
    )

    const viewer = { ...user.ctx, role: "VIEWER" as const }
    await expect(
      createCategory(viewer, { name: "Blocked", kind: "EXPENSE" })
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      updateCategory(viewer, "missing", { name: "Blocked" })
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(archiveCategory(viewer, "missing")).rejects.toBeInstanceOf(
      ForbiddenError
    )
  })
})

describe("transactions service", () => {
  it("parses valid dates and rejects malformed ones", () => {
    expect(parseCalendarDate("2026-12-31").toISOString()).toBe(
      "2026-12-31T00:00:00.000Z"
    )
    expect(() => parseCalendarDate("31-12-2026")).toThrow(ValidationError)
    expect(() => parseCalendarDate("2026-02-30")).toThrow(ValidationError)
  })

  it("creates, lists, reads, updates and soft-deletes transactions", async () => {
    const user = await createTestUser()
    const { account, expenseCategory, incomeCategory } = await starterData(user)
    const payee = await getDb().payee.create({
      data: { workspaceId: user.workspace.id, name: "Cafe" },
    })

    const expense = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(50000),
      date: "2026-12-10",
      payeeId: payee.id,
      note: "Team lunch",
      splits: [{ categoryId: expenseCategory.id, amount: BigInt(50000) }],
    })
    expect(expense).toMatchObject({
      workspaceId: user.workspace.id,
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(50000),
      homeAmount: BigInt(50000),
      currency: "INR",
      note: "Team lunch",
      status: "POSTED",
      createdById: user.user.id,
    })
    expect(expense.splits).toHaveLength(1)
    expect(expense.payee?.name).toBe("Cafe")

    const multi = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(10000),
      date: "2026-12-11",
      status: "PENDING",
      splits: [
        { categoryId: expenseCategory.id, amount: BigInt(6000) },
        { categoryId: expenseCategory.id, amount: BigInt(4000) },
      ],
    })
    expect(multi.splits).toHaveLength(2)

    const income = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "INCOME",
      amount: BigInt(900000),
      date: "2026-12-01",
      splits: [{ categoryId: incomeCategory.id, amount: BigInt(900000) }],
    })
    expect(income.type).toBe("INCOME")

    const transfer = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "TRANSFER",
      amount: BigInt(25000),
      date: "2026-12-12",
    })
    expect(transfer.splits).toHaveLength(0)

    const list = await listTransactions(user.ctx, { limit: 2 })
    expect(list).toHaveLength(2)
    const all = await listTransactions(user.ctx)
    expect(all.map((t) => t.id)).toContain(expense.id)

    const fetched = await getTransaction(user.ctx, expense.id)
    expect(fetched.id).toBe(expense.id)

    const updated = await updateTransaction(user.ctx, expense.id, {
      note: "Updated note",
      payeeId: null,
      status: "POSTED",
    })
    expect(updated.note).toBe("Updated note")
    expect(updated.payeeId).toBeNull()

    await expect(deleteTransaction(user.ctx, expense.id)).resolves.toEqual({
      id: expense.id,
      deleted: true,
    })
    await expect(getTransaction(user.ctx, expense.id)).rejects.toBeInstanceOf(
      NotFoundError
    )
    expect((await listTransactions(user.ctx)).map((t) => t.id)).not.toContain(
      expense.id
    )
    await expect(
      deleteTransaction(user.ctx, expense.id)
    ).rejects.toBeInstanceOf(NotFoundError)
    await expect(
      updateTransaction(user.ctx, expense.id, { note: "Gone" })
    ).rejects.toBeInstanceOf(NotFoundError)
  })

  it("validates amount, date, splits, references and writes", async () => {
    const user = await createTestUser()
    const other = await createTestUser()
    const { account, expenseCategory, incomeCategory } = await starterData(user)
    const { account: otherAccount, expenseCategory: otherCategory } =
      await starterData(other)

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "TRANSFER",
        amount: BigInt(0),
        date: "2026-12-01",
      })
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      fields: { amount: expect.any(String) },
    })

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "TRANSFER",
        amount: BigInt(100),
        date: "not-a-date",
      })
    ).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
      fields: { date: expect.any(String) },
    })

    await expect(
      createTransaction(user.ctx, {
        accountId: "missing-account",
        type: "TRANSFER",
        amount: BigInt(100),
        date: "2026-12-01",
      })
    ).rejects.toBeInstanceOf(NotFoundError)

    await expect(
      createTransaction(user.ctx, {
        accountId: otherAccount.id,
        type: "TRANSFER",
        amount: BigInt(100),
        date: "2026-12-01",
      })
    ).rejects.toBeInstanceOf(NotFoundError)

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "EXPENSE",
        amount: BigInt(100),
        date: "2026-12-01",
      })
    ).rejects.toMatchObject({
      fields: { splits: expect.any(String) },
    })

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "EXPENSE",
        amount: BigInt(100),
        date: "2026-12-01",
        splits: [{ categoryId: expenseCategory.id, amount: BigInt(90) }],
      })
    ).rejects.toMatchObject({
      fields: { splits: expect.any(String) },
    })

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "EXPENSE",
        amount: BigInt(100),
        date: "2026-12-01",
        splits: [
          { categoryId: expenseCategory.id, amount: BigInt(100) },
          { categoryId: expenseCategory.id, amount: BigInt(0) },
        ],
      })
    ).rejects.toMatchObject({
      fields: { splits: expect.any(String) },
    })

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "EXPENSE",
        amount: BigInt(100),
        date: "2026-12-01",
        splits: [{ categoryId: otherCategory.id, amount: BigInt(100) }],
      })
    ).rejects.toBeInstanceOf(NotFoundError)

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "EXPENSE",
        amount: BigInt(100),
        date: "2026-12-01",
        splits: [{ categoryId: incomeCategory.id, amount: BigInt(100) }],
      })
    ).rejects.toMatchObject({
      fields: { splits: expect.any(String) },
    })

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "TRANSFER",
        amount: BigInt(100),
        date: "2026-12-01",
        splits: [{ categoryId: expenseCategory.id, amount: BigInt(100) }],
      })
    ).rejects.toMatchObject({
      fields: { splits: expect.any(String) },
    })

    await expect(
      createTransaction(user.ctx, {
        accountId: account.id,
        type: "TRANSFER",
        amount: BigInt(100),
        date: "2026-12-01",
        payeeId: "missing-payee",
      })
    ).rejects.toBeInstanceOf(NotFoundError)

    const transfer = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "TRANSFER",
      amount: BigInt(100),
      date: "2026-12-01",
    })
    await expect(
      updateTransaction(user.ctx, transfer.id, { payeeId: "missing-payee" })
    ).rejects.toBeInstanceOf(NotFoundError)

    const viewer = { ...user.ctx, role: "VIEWER" as const }
    await expect(
      createTransaction(viewer, {
        accountId: account.id,
        type: "TRANSFER",
        amount: BigInt(100),
        date: "2026-12-01",
      })
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(
      updateTransaction(viewer, transfer.id, { note: "Blocked" })
    ).rejects.toBeInstanceOf(ForbiddenError)
    await expect(deleteTransaction(viewer, transfer.id)).rejects.toBeInstanceOf(
      ForbiddenError
    )
  })
})
