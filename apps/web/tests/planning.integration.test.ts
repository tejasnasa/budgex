import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { getDb } from "@/server/db"
import { getDashboardSummary, upsertBudget } from "@/server/services/budgets"
import { createDebt, getDebtPlan } from "@/server/services/debts"
import {
  addGoalContribution,
  createGoal,
  getGoal,
  listGoals,
  updateGoal,
} from "@/server/services/goals"
import {
  confirmSubscription,
  createRecurringRule,
  listBillOccurrences,
  listSubscriptions,
  markOccurrencePaid,
  syncRecurringOccurrences,
} from "@/server/services/recurring"
import { createTransaction } from "@/server/services/transactions"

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

describe("planning services", () => {
  it("tracks goals, contributions, pause/complete, and planned reserve", async () => {
    const user = await createTestUser({ name: "Goal User" })
    const goal = await createGoal(user.ctx, {
      name: "Emergency Fund",
      targetAmount: BigInt(100_000_00),
      deadline: "2027-06-01",
      plannedMonthly: BigInt(10_000_00),
      roundUpMultiple: BigInt(10_00),
    })

    await addGoalContribution(user.ctx, goal.id, {
      amount: BigInt(25_000_00),
      date: "2026-12-01",
      note: "Initial deposit",
    })
    await addGoalContribution(user.ctx, goal.id, {
      amount: BigInt(-5_000_00),
      date: "2026-12-10",
      note: "Withdrawal",
    })

    const detail = await getGoal(user.ctx, goal.id, "2026-12-15")
    expect(detail.contributedAmount).toBe(BigInt(20_000_00))
    expect(detail.progress.remainingAmount).toBe(BigInt(80_000_00))
    expect(detail.progress.projectedDate).not.toBeNull()

    await updateGoal(user.ctx, goal.id, { status: "PAUSED" })
    const list = await listGoals(user.ctx, "2026-12-15")
    expect(list[0]?.status).toBe("PAUSED")
  })

  it("materializes recurring occurrences idempotently and updates safe-to-spend when paid", async () => {
    const user = await createTestUser({ name: "Bills User" })
    const prisma = getDb()
    const account = await prisma.financialAccount.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, name: "Cash" },
    })
    const category = await prisma.category.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, name: "Rent" },
    })
    const salaryCategory = await prisma.category.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, kind: "INCOME" },
    })

    // Seed starting balance of ₹50,000 and budget of ₹50,000
    await createTransaction(user.ctx, {
      accountId: account.id,
      type: "INCOME",
      amount: BigInt(50_000_00),
      date: "2026-12-01",
      note: "Salary",
      splits: [{ categoryId: salaryCategory.id, amount: BigInt(50_000_00) }],
    })
    await upsertBudget(user.ctx, {
      categoryId: category.id,
      month: "2026-12-01",
      limit: BigInt(50_000_00),
    })

    const rule = await createRecurringRule(user.ctx, {
      name: "Monthly Rent",
      accountId: account.id,
      categoryId: category.id,
      amount: BigInt(15_000_00),
      frequency: "MONTHLY",
      anchorDate: "2026-12-15",
    })

    // Run sync concurrently twice -> still only 1 occurrence per due date
    await Promise.all([
      syncRecurringOccurrences(user.ctx, {
        ruleId: rule.id,
        referenceDate: "2026-12-10",
        lookaheadDays: 10,
      }),
      syncRecurringOccurrences(user.ctx, {
        ruleId: rule.id,
        referenceDate: "2026-12-10",
        lookaheadDays: 10,
      }),
    ])

    const bills = await listBillOccurrences(user.ctx, {
      from: "2026-12-01",
      to: "2026-12-31",
      referenceDate: "2026-12-10",
    })
    expect(bills).toHaveLength(1)
    expect(bills[0]?.status).toBe("UPCOMING")

    const beforePay = await getDashboardSummary(user.ctx, "2026-12-10")
    expect(beforePay.reservedBills).toBe(BigInt(15_000_00))
    expect(beforePay.safeToSpend.totalAvailable).toBe(BigInt(35_000_00))

    // Mark paid creates the transaction and clears the reserved bill
    await markOccurrencePaid(user.ctx, bills[0]!.id)
    const afterPay = await getDashboardSummary(user.ctx, "2026-12-10")
    expect(afterPay.reservedBills).toBe(BigInt(0))
    expect(afterPay.spending).toBe(BigInt(15_000_00))
    expect(afterPay.safeToSpend.totalAvailable).toBe(BigInt(35_000_00))
  })

  it("detects subscriptions and compares debt payoff strategies", async () => {
    const user = await createTestUser({ name: "Sub Debt User" })
    const prisma = getDb()
    const account = await prisma.financialAccount.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, name: "Cash" },
    })
    const expenseCategory = await prisma.category.findFirstOrThrow({
      where: { workspaceId: user.workspace.id, kind: "EXPENSE" },
    })

    for (const [date, amt] of [
      ["2026-09-10", BigInt(49_900)],
      ["2026-10-10", BigInt(49_900)],
      ["2026-11-10", BigInt(64_900)],
    ] as const) {
      await createTransaction(user.ctx, {
        accountId: account.id,
        type: "EXPENSE",
        amount: amt,
        date,
        payeeName: "StreamBox",
        splits: [{ categoryId: expenseCategory.id, amount: amt }],
      })
    }

    const beforeConfirm = await listSubscriptions(user.ctx)
    expect(
      beforeConfirm.suggestions.some((s) => s.payeeName === "StreamBox")
    ).toBe(true)

    await confirmSubscription(user.ctx, {
      payeeName: "StreamBox",
      amount: BigInt(64_900),
      frequency: "MONTHLY",
    })
    const afterConfirm = await listSubscriptions(user.ctx)
    expect(afterConfirm.confirmed).toHaveLength(1)
    expect(
      afterConfirm.suggestions.some((s) => s.payeeName === "StreamBox")
    ).toBe(false)

    await createDebt(user.ctx, {
      name: "Store Card",
      balance: BigInt(20_000_00),
      aprBps: 2400,
      minimumPayment: BigInt(1_000_00),
    })
    await createDebt(user.ctx, {
      name: "Friend Loan",
      balance: BigInt(10_000_00),
      aprBps: 0,
      minimumPayment: BigInt(500_00),
    })

    const plan = await getDebtPlan(user.ctx, BigInt(2_000_00), "2026-12-01")
    expect(plan.comparison.avalanche.neverPaidOff).toBe(false)
    expect(plan.comparison.avalanche.totalInterest).toBeLessThanOrEqual(
      plan.comparison.snowball.totalInterest
    )
  })
})
