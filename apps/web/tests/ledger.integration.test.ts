import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { getDb } from "@/server/db"
import { NotFoundError } from "@/server/errors"
import {
  createAccount,
  getAccountWithBalance,
  listAccountsWithBalances,
  reconcileAccount,
} from "@/server/services/accounts"
import { createCategory, mergeCategories } from "@/server/services/categories"
import {
  bulkUpdateTransactions,
  createTransaction,
  createTransfer,
  deleteTransaction,
  duplicateTransaction,
  queryTransactions,
  restoreTransaction,
  updateTransaction,
} from "@/server/services/transactions"

import {
  createTestUser,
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

describe("ledger operations", () => {
  it("derives account balances across create, edit, delete, undo and reconcile", async () => {
    const user = await createTestUser()
    const account = await createAccount(user.ctx, {
      name: "HDFC Checking",
      type: "BANK",
      currency: "INR",
      openingBalance: BigInt(100_000),
    })
    const food = await createCategory(user.ctx, {
      name: "Lunch",
      kind: "EXPENSE",
    })
    const bonus = await createCategory(user.ctx, {
      name: "Bonus",
      kind: "INCOME",
    })

    const exp = await createTransaction(user.ctx, {
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(25_000),
      date: "2026-12-01",
      splits: [{ categoryId: food.id, amount: BigInt(25_000) }],
    })
    await createTransaction(user.ctx, {
      accountId: account.id,
      type: "INCOME",
      amount: BigInt(50_000),
      date: "2026-12-02",
      splits: [{ categoryId: bonus.id, amount: BigInt(50_000) }],
    })

    expect((await getAccountWithBalance(user.ctx, account.id)).balance).toBe(
      BigInt(125_000)
    )

    await updateTransaction(user.ctx, exp.id, { amount: BigInt(15_000) })
    expect((await getAccountWithBalance(user.ctx, account.id)).balance).toBe(
      BigInt(135_000)
    )

    await deleteTransaction(user.ctx, exp.id)
    expect((await getAccountWithBalance(user.ctx, account.id)).balance).toBe(
      BigInt(150_000)
    )

    await restoreTransaction(user.ctx, exp.id)
    expect((await getAccountWithBalance(user.ctx, account.id)).balance).toBe(
      BigInt(135_000)
    )

    const reconciled = await reconcileAccount(user.ctx, account.id, {
      actualBalance: BigInt(130_000),
      date: "2026-12-03",
      note: "Bank fee",
    })
    expect(reconciled.difference).toBe(BigInt(-5_000))
    expect(reconciled.adjustment?.type).toBe("ADJUSTMENT")
    expect((await getAccountWithBalance(user.ctx, account.id)).balance).toBe(
      BigInt(130_000)
    )
  })

  it("keeps transfers atomic and neutral across same-currency accounts", async () => {
    const user = await createTestUser()
    const bank = await createAccount(user.ctx, {
      name: "Bank Transfer Source",
      type: "BANK",
      openingBalance: BigInt(50_000),
    })
    const savings = await createAccount(user.ctx, {
      name: "Savings Transfer Target",
      type: "SAVINGS",
      openingBalance: BigInt(20_000),
    })

    await expect(
      createTransfer(user.ctx, {
        fromAccountId: bank.id,
        toAccountId: "missing-account",
        amount: BigInt(10_000),
        date: "2026-12-05",
      })
    ).rejects.toBeInstanceOf(NotFoundError)

    expect((await getAccountWithBalance(user.ctx, bank.id)).balance).toBe(
      BigInt(50_000)
    )

    const transfer = await createTransfer(user.ctx, {
      fromAccountId: bank.id,
      toAccountId: savings.id,
      amount: BigInt(10_000),
      date: "2026-12-06",
      note: "Monthly savings",
    })
    expect(transfer.outflow.amount).toBe(BigInt(-10_000))
    expect(transfer.inflow.amount).toBe(BigInt(10_000))

    const accounts = await listAccountsWithBalances(user.ctx)
    const bankAfter = accounts.find((a) => a.id === bank.id)!
    const savingsAfter = accounts.find((a) => a.id === savings.id)!
    expect(bankAfter.balance).toBe(BigInt(40_000))
    expect(savingsAfter.balance).toBe(BigInt(30_000))
    expect(bankAfter.balance + savingsAfter.balance).toBe(BigInt(70_000))

    await deleteTransaction(user.ctx, transfer.outflow.id)
    expect((await getAccountWithBalance(user.ctx, bank.id)).balance).toBe(
      BigInt(50_000)
    )
    expect((await getAccountWithBalance(user.ctx, savings.id)).balance).toBe(
      BigInt(20_000)
    )
  })

  it("merges categories without losing any splits", async () => {
    const user = await createTestUser()
    const account = await getDb().financialAccount.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, name: "Cash" },
    })
    const source = await createCategory(user.ctx, {
      name: "Eating Out",
      kind: "EXPENSE",
    })
    const target = await createCategory(user.ctx, {
      name: "Dining",
      kind: "EXPENSE",
    })

    await createTransaction(user.ctx, {
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(1200),
      date: "2026-12-10",
      splits: [{ categoryId: source.id, amount: BigInt(1200) }],
    })
    await createTransaction(user.ctx, {
      accountId: account.id,
      type: "EXPENSE",
      amount: BigInt(800),
      date: "2026-12-11",
      splits: [{ categoryId: source.id, amount: BigInt(800) }],
    })

    const merged = await mergeCategories(user.ctx, source.id, target.id)
    expect(merged.movedSplits).toBe(2)

    const targetSplits = await getDb().transactionSplit.findMany({
      where: { categoryId: target.id },
    })
    expect(targetSplits).toHaveLength(2)
    const sourceAfter = await getDb().category.findUniqueOrThrow({
      where: { id: source.id },
    })
    expect(sourceAfter.archivedAt).not.toBeNull()
  })

  it("paginates stably with cursors and supports duplicate and bulk updates", async () => {
    const user = await createTestUser()
    const account = await getDb().financialAccount.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, name: "Cash" },
    })
    const food = await createCategory(user.ctx, {
      name: "Cafe",
      kind: "EXPENSE",
    })
    const travel = await createCategory(user.ctx, {
      name: "Metro",
      kind: "EXPENSE",
    })

    const createdIds: string[] = []
    for (let i = 0; i < 5; i += 1) {
      const tx = await createTransaction(user.ctx, {
        accountId: account.id,
        type: "EXPENSE",
        amount: BigInt(1000 + i),
        date: "2026-12-15",
        payeeName: `Vendor ${i}`,
        tagNames: i % 2 === 0 ? ["work"] : ["personal"],
        splits: [{ categoryId: food.id, amount: BigInt(1000 + i) }],
      })
      createdIds.push(tx.id)
    }

    const page1 = await queryTransactions(user.ctx, { limit: 2 })
    expect(page1.items).toHaveLength(2)
    expect(page1.hasMore).toBe(true)

    const page2 = await queryTransactions(user.ctx, {
      limit: 2,
      cursor: page1.nextCursor,
    })
    expect(page2.items).toHaveLength(2)
    expect(page2.hasMore).toBe(true)

    const page3 = await queryTransactions(user.ctx, {
      limit: 2,
      cursor: page2.nextCursor,
    })
    expect(page3.items).toHaveLength(1)
    expect(page3.hasMore).toBe(false)

    const seen = new Set([
      ...page1.items.map((r) => r.id),
      ...page2.items.map((r) => r.id),
      ...page3.items.map((r) => r.id),
    ])
    expect(seen.size).toBe(5)

    const dup = await duplicateTransaction(
      user.ctx,
      createdIds[0]!,
      "2026-12-16"
    )
    expect(dup.id).not.toBe(createdIds[0])
    expect(dup.amount).toBe(BigInt(1000))

    await bulkUpdateTransactions(user.ctx, {
      ids: [createdIds[0]!, createdIds[1]!],
      categoryId: travel.id,
    })
    const filtered = await queryTransactions(user.ctx, {
      categoryId: travel.id,
    })
    expect(filtered.items).toHaveLength(2)
  })
})
