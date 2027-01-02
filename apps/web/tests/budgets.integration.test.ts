import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { createAccount } from "@/server/services/accounts"
import {
  applyAverageBudgets,
  copyPreviousMonthBudgets,
  getBudgetOverview,
  getDashboardSummary,
  upsertBudget,
} from "@/server/services/budgets"
import { createCategory } from "@/server/services/categories"
import {
  createTransaction,
  createTransfer,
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

describe("budgets and dashboard services", () => {
  it("tracks spending against limits with rollover and ignores transfers", async () => {
    const user = await createTestUser()
    const bank = await createAccount(user.ctx, {
      name: "Budget Bank",
      type: "BANK",
      openingBalance: BigInt(100_000),
    })
    const savings = await createAccount(user.ctx, {
      name: "Budget Savings",
      type: "SAVINGS",
      openingBalance: BigInt(50_000),
    })
    const food = await createCategory(user.ctx, {
      name: "Groceries Budget",
      kind: "EXPENSE",
    })
    const salary = await createCategory(user.ctx, {
      name: "Monthly Salary",
      kind: "INCOME",
    })

    // November: budget 20,000, spend 12,000 -> rollover +8,000 into December
    await upsertBudget(user.ctx, {
      categoryId: food.id,
      month: "2026-11",
      limit: BigInt(20_000),
      rollover: true,
    })
    await createTransaction(user.ctx, {
      accountId: bank.id,
      type: "EXPENSE",
      amount: BigInt(12_000),
      date: "2026-11-10",
      splits: [{ categoryId: food.id, amount: BigInt(12_000) }],
    })

    // December: copy last month budget, spend 10,000 + transfer 15,000 + income 50,000
    const copied = await copyPreviousMonthBudgets(user.ctx, "2026-12")
    expect(copied.copied).toBe(1)

    await createTransaction(user.ctx, {
      accountId: bank.id,
      type: "EXPENSE",
      amount: BigInt(10_000),
      date: "2026-12-05",
      splits: [{ categoryId: food.id, amount: BigInt(10_000) }],
    })
    await createTransaction(user.ctx, {
      accountId: bank.id,
      type: "INCOME",
      amount: BigInt(50_000),
      date: "2026-12-01",
      splits: [{ categoryId: salary.id, amount: BigInt(50_000) }],
    })
    await createTransfer(user.ctx, {
      fromAccountId: bank.id,
      toAccountId: savings.id,
      amount: BigInt(15_000),
      date: "2026-12-06",
    })

    const overview = await getBudgetOverview(user.ctx, "2026-12-15")
    const foodLine = overview.lines.find((l) => l.categoryId === food.id)!
    expect(foodLine.limit).toBe(BigInt(20_000))
    expect(foodLine.rolloverIn).toBe(BigInt(8_000))
    expect(foodLine.effectiveLimit).toBe(BigInt(28_000))
    expect(foodLine.spent).toBe(BigInt(10_000))
    expect(foodLine.remaining).toBe(BigInt(18_000))

    const dashboard = await getDashboardSummary(user.ctx, "2026-12-15")
    expect(dashboard.income).toBe(BigInt(50_000))
    expect(dashboard.spending).toBe(BigInt(10_000))
    expect(dashboard.netSaved).toBe(BigInt(40_000))
    expect(dashboard.safeToSpend.totalAvailable).toBe(BigInt(18_000))

    const avg = await applyAverageBudgets(user.ctx, "2027-01", 2)
    expect(avg.updated).toBe(1)
  })
})
