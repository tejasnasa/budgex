import {
  addDays,
  budgetPeriodForDate,
  calculateBudgetLine,
  calculateSafeToSpend,
  formatCalendarDate,
  todayInTimezone,
  type BudgetPeriod,
} from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ValidationError } from "@/server/errors"
import { listAccountsWithBalances } from "./accounts"
import { getPlannedGoalReserve, listGoals } from "./goals"
import {
  getReservedBillsTotal,
  listBillOccurrences,
  syncRecurringOccurrences,
} from "./recurring"
import { listTransactions, parseCalendarDate } from "./transactions"

const SPENDING_ACCOUNT_TYPES = new Set(["CASH", "BANK", "WALLET"])

function shiftMonthKey(monthKey: string, delta: number): string {
  const year = Number(monthKey.slice(0, 4))
  const month = Number(monthKey.slice(5, 7))
  const total = year * 12 + (month - 1) + delta
  const nextYear = Math.floor(total / 12)
  const nextMonth = (total % 12) + 1
  return `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`
}

async function spentByCategoryInRange(
  ctx: ServiceContext,
  startDate: string,
  endDate: string
): Promise<Map<string, bigint>> {
  const splits = await getDb().transactionSplit.findMany({
    where: {
      transaction: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        status: "POSTED",
        type: "EXPENSE",
        date: {
          gte: parseCalendarDate(startDate),
          lte: parseCalendarDate(endDate),
        },
      },
    },
    select: {
      categoryId: true,
      amount: true,
    },
  })

  const totals = new Map<string, bigint>()
  for (const split of splits) {
    totals.set(
      split.categoryId,
      (totals.get(split.categoryId) ?? BigInt(0)) + split.amount
    )
  }
  return totals
}

export async function getBudgetOverview(
  ctx: ServiceContext,
  referenceDate?: string
) {
  const db = getDb()
  const workspace = await db.workspace.findFirst({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true, timezone: true, monthStartDay: true },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")

  const today = referenceDate ?? todayInTimezone(workspace.timezone)
  const period: BudgetPeriod = budgetPeriodForDate(
    today,
    workspace.monthStartDay
  )
  const prevMonthKey = shiftMonthKey(period.monthKey, -1)
  const prevPeriod = budgetPeriodForDate(
    addDays(period.start, -1),
    workspace.monthStartDay
  )

  const [categories, currentBudgets, prevBudgets, currentSpent, prevSpent] =
    await Promise.all([
      db.category.findMany({
        where: {
          workspaceId: ctx.workspaceId,
          archivedAt: null,
          kind: "EXPENSE",
        },
        include: { group: true },
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      }),
      db.budget.findMany({
        where: {
          workspaceId: ctx.workspaceId,
          month: parseCalendarDate(period.monthKey),
        },
      }),
      db.budget.findMany({
        where: {
          workspaceId: ctx.workspaceId,
          month: parseCalendarDate(prevMonthKey),
        },
      }),
      spentByCategoryInRange(ctx, period.start, period.end),
      spentByCategoryInRange(ctx, prevPeriod.start, prevPeriod.end),
    ])

  const currentBudgetByCategory = new Map(
    currentBudgets.map((b) => [b.categoryId, b])
  )
  const prevBudgetByCategory = new Map(
    prevBudgets.map((b) => [b.categoryId, b])
  )

  let totalBudgeted = BigInt(0)
  let totalEffective = BigInt(0)
  let totalSpent = BigInt(0)
  let totalRemaining = BigInt(0)

  const lines = categories.map((category) => {
    const budget = currentBudgetByCategory.get(category.id)
    const prevBudget = prevBudgetByCategory.get(category.id)
    const spent = currentSpent.get(category.id) ?? BigInt(0)
    const rolloverIn =
      prevBudget && prevBudget.rollover
        ? prevBudget.limit - (prevSpent.get(category.id) ?? BigInt(0))
        : BigInt(0)

    const limit = budget?.limit ?? BigInt(0)
    const calc = calculateBudgetLine({
      limit,
      spent,
      rolloverEnabled: budget?.rollover ?? false,
      rolloverIn: budget?.rollover ? rolloverIn : BigInt(0),
    })

    if (budget) {
      totalBudgeted += calc.limit
      totalEffective += calc.effectiveLimit
      totalSpent += calc.spent
      totalRemaining += calc.remaining
    }

    return {
      budgetId: budget?.id ?? null,
      categoryId: category.id,
      categoryName: category.name,
      categoryIcon: category.icon,
      categoryColor: category.color,
      groupName: category.group?.name ?? null,
      hasBudget: Boolean(budget),
      rollover: budget?.rollover ?? false,
      ...calc,
    }
  })

  return {
    homeCurrency: workspace.homeCurrency,
    monthStartDay: workspace.monthStartDay,
    period,
    totals: {
      budgeted: totalBudgeted,
      effectiveLimit: totalEffective,
      spent: totalSpent,
      remaining: totalRemaining,
    },
    lines,
  }
}

export async function upsertBudget(
  ctx: ServiceContext,
  input: {
    categoryId: string
    month: string
    limit: bigint
    rollover?: boolean
  }
) {
  assertCanWrite(ctx)
  if (input.limit < BigInt(0)) {
    throw new ValidationError({ limit: "Limit must be zero or greater." })
  }
  const monthDate = parseCalendarDate(`${input.month.slice(0, 7)}-01`)
  const db = getDb()

  const category = await db.category.findFirst({
    where: {
      id: input.categoryId,
      workspaceId: ctx.workspaceId,
      kind: "EXPENSE",
    },
    select: { id: true },
  })
  if (!category) throw new NotFoundError("Expense category not found.")

  return db.budget.upsert({
    where: {
      categoryId_month: {
        categoryId: category.id,
        month: monthDate,
      },
    },
    create: {
      workspaceId: ctx.workspaceId,
      categoryId: category.id,
      month: monthDate,
      limit: input.limit,
      rollover: input.rollover ?? false,
    },
    update: {
      limit: input.limit,
      ...(input.rollover !== undefined ? { rollover: input.rollover } : {}),
    },
  })
}

export async function deleteBudget(ctx: ServiceContext, budgetId: string) {
  assertCanWrite(ctx)
  const result = await getDb().budget.deleteMany({
    where: { id: budgetId, workspaceId: ctx.workspaceId },
  })
  if (result.count === 0) throw new NotFoundError("Budget not found.")
  return { id: budgetId, deleted: true }
}

export async function copyPreviousMonthBudgets(
  ctx: ServiceContext,
  targetMonth: string
) {
  assertCanWrite(ctx)
  const targetKey = `${targetMonth.slice(0, 7)}-01`
  const prevKey = shiftMonthKey(targetKey, -1)
  const db = getDb()

  const prevBudgets = await db.budget.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      month: parseCalendarDate(prevKey),
    },
  })

  if (prevBudgets.length === 0) {
    return { copied: 0 }
  }

  const targetDate = parseCalendarDate(targetKey)
  await db.$transaction(
    prevBudgets.map((item) =>
      db.budget.upsert({
        where: {
          categoryId_month: {
            categoryId: item.categoryId,
            month: targetDate,
          },
        },
        create: {
          workspaceId: ctx.workspaceId,
          categoryId: item.categoryId,
          month: targetDate,
          limit: item.limit,
          rollover: item.rollover,
        },
        update: {
          limit: item.limit,
          rollover: item.rollover,
        },
      })
    )
  )

  return { copied: prevBudgets.length }
}

export async function applyAverageBudgets(
  ctx: ServiceContext,
  targetMonth: string,
  monthsBack = 3
) {
  assertCanWrite(ctx)
  const count = Math.min(Math.max(1, monthsBack), 12)
  const targetKey = `${targetMonth.slice(0, 7)}-01`
  const startKey = shiftMonthKey(targetKey, -count)
  const endDate = addDays(targetKey, -1)

  const spent = await spentByCategoryInRange(ctx, startKey, endDate)
  if (spent.size === 0) return { updated: 0 }

  const targetDate = parseCalendarDate(targetKey)
  const db = getDb()
  const entries = Array.from(spent.entries())

  await db.$transaction(
    entries.map(([categoryId, total]) => {
      const avg = total / BigInt(count)
      return db.budget.upsert({
        where: {
          categoryId_month: {
            categoryId,
            month: targetDate,
          },
        },
        create: {
          workspaceId: ctx.workspaceId,
          categoryId,
          month: targetDate,
          limit: avg,
          rollover: false,
        },
        update: {
          limit: avg,
        },
      })
    })
  )

  return { updated: entries.length }
}

export async function getDashboardSummary(
  ctx: ServiceContext,
  referenceDate?: string
) {
  const [overview, accounts, recentTransactions, periodTotals] =
    await Promise.all([
      getBudgetOverview(ctx, referenceDate),
      listAccountsWithBalances(ctx),
      listTransactions(ctx, { limit: 6 }),
      getDb().transaction.groupBy({
        by: ["type"],
        where: {
          workspaceId: ctx.workspaceId,
          deletedAt: null,
          status: "POSTED",
          type: { in: ["INCOME", "EXPENSE"] },
        },
        _sum: { homeAmount: true },
      }),
    ])

  await syncRecurringOccurrences(ctx, {
    referenceDate,
    lookaheadDays: 45,
  })

  const [reservedBills, reservedGoals, upcomingBills, goals] =
    await Promise.all([
      getReservedBillsTotal(
        ctx,
        overview.homeCurrency,
        overview.period.start,
        overview.period.end
      ),
      getPlannedGoalReserve(ctx, overview.homeCurrency),
      listBillOccurrences(ctx, {
        from: overview.period.start,
        to: overview.period.end,
        referenceDate,
      }),
      listGoals(ctx, referenceDate),
    ])

  const periodIncomeExpense = await getDb().transaction.groupBy({
    by: ["type"],
    where: {
      workspaceId: ctx.workspaceId,
      deletedAt: null,
      status: "POSTED",
      type: { in: ["INCOME", "EXPENSE"] },
      date: {
        gte: parseCalendarDate(overview.period.start),
        lte: parseCalendarDate(overview.period.end),
      },
    },
    _sum: { homeAmount: true },
  })

  const income =
    periodIncomeExpense.find((r) => r.type === "INCOME")?._sum.homeAmount ??
    BigInt(0)
  const spending =
    periodIncomeExpense.find((r) => r.type === "EXPENSE")?._sum.homeAmount ??
    BigInt(0)

  const spendingAccountsBalance = accounts
    .filter(
      (a) =>
        a.currency === overview.homeCurrency &&
        SPENDING_ACCOUNT_TYPES.has(a.type)
    )
    .reduce((sum, a) => sum + a.balance, BigInt(0))

  const totalBalance = accounts
    .filter((a) => a.currency === overview.homeCurrency)
    .reduce((sum, a) => sum + a.balance, BigInt(0))

  const hasBudgets = overview.totals.effectiveLimit > BigInt(0)
  const reservedBillsAndGoals = reservedBills + reservedGoals
  const safeToSpend = calculateSafeToSpend({
    spendingAccountsBalance,
    budgetRemaining: overview.totals.remaining,
    hasBudgets,
    reservedBillsAndGoals,
    daysRemaining: overview.period.remainingDays,
  })

  const topCategories = overview.lines
    .filter((line) => line.spent > BigInt(0))
    .sort((a, b) => (a.spent > b.spent ? -1 : a.spent < b.spent ? 1 : 0))
    .slice(0, 5)

  return {
    homeCurrency: overview.homeCurrency,
    period: overview.period,
    income,
    spending,
    netSaved: income - spending,
    totalBalance,
    safeToSpend,
    reservedBills,
    reservedGoals,
    upcomingBills: upcomingBills
      .filter(
        (b) =>
          b.status === "OVERDUE" ||
          b.status === "DUE" ||
          b.status === "UPCOMING"
      )
      .slice(0, 4),
    activeGoals: goals.filter((g) => g.status === "ACTIVE").slice(0, 3),
    budgetTotals: overview.totals,
    budgetLines: overview.lines.filter((line) => line.hasBudget).slice(0, 6),
    topCategories,
    accounts,
    recentTransactions: recentTransactions.map((tx) => ({
      ...tx,
      date: formatCalendarDate(tx.date),
    })),
    allTimeIncome:
      periodTotals.find((r) => r.type === "INCOME")?._sum.homeAmount ??
      BigInt(0),
    allTimeSpending:
      periodTotals.find((r) => r.type === "EXPENSE")?._sum.homeAmount ??
      BigInt(0),
  }
}
