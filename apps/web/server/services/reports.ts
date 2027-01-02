import {
  addDays,
  buildCashFlowSeries,
  buildSpendingHeatmap,
  buildTopPayees,
  dueOccurrencesBetween,
  forecastBalance,
  formatCalendarDate,
  todayInTimezone,
} from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError } from "@/server/errors"
import { listAccountsWithBalances } from "./accounts"
import { listDebts } from "./debts"

const LIABILITY_TYPES = new Set(["CREDIT_CARD", "LOAN"])

export async function getReportsOverview(
  ctx: ServiceContext,
  referenceDate?: string
) {
  const db = getDb()
  const workspace = await db.workspace.findFirst({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true, timezone: true },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")

  const today = referenceDate ?? todayInTimezone(workspace.timezone)
  const yearStart = `${today.slice(0, 4)}-01-01`
  const ninetyDaysAgo = addDays(today, -89)

  const [transactions, accounts, debts, rules] = await Promise.all([
    db.transaction.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        status: "POSTED",
      },
      include: {
        payee: { select: { name: true } },
        splits: { include: { category: { select: { name: true } } } },
      },
      orderBy: { date: "asc" },
      take: 10000,
    }),
    listAccountsWithBalances(ctx),
    listDebts(ctx),
    db.recurringRule.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        active: true,
        currency: workspace.homeCurrency,
      },
    }),
  ])

  const samples = transactions.map((tx) => ({
    date: formatCalendarDate(tx.date),
    type: tx.type,
    homeAmount: tx.homeAmount,
    payeeName: tx.payee?.name ?? null,
  }))

  const cashFlow = buildCashFlowSeries(samples)
  const topPayees = buildTopPayees(samples, 10)
  const heatmap = buildSpendingHeatmap(samples, addDays(today, -83), today)

  // Category totals (expense)
  const categoryMap = new Map<string, bigint>()
  for (const tx of transactions) {
    if (tx.type !== "EXPENSE") continue
    for (const split of tx.splits) {
      const name = split.category.name
      categoryMap.set(name, (categoryMap.get(name) ?? BigInt(0)) + split.amount)
    }
  }
  const categoryTotals = Array.from(categoryMap.entries())
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => (a.total > b.total ? -1 : a.total < b.total ? 1 : 0))

  // Net worth
  let assets = BigInt(0)
  let liabilities = BigInt(0)
  for (const acc of accounts) {
    if (acc.currency !== workspace.homeCurrency) continue
    if (LIABILITY_TYPES.has(acc.type)) {
      liabilities += acc.balance < BigInt(0) ? -acc.balance : acc.balance
    } else if (acc.balance >= BigInt(0)) {
      assets += acc.balance
    } else {
      liabilities += -acc.balance
    }
  }
  for (const debt of debts) {
    if (debt.currency !== workspace.homeCurrency) continue
    liabilities += debt.balance
  }
  const netWorth = assets - liabilities

  // 90-day forecast using scheduled recurring rules + recent average daily variable spend
  const spendingBalance = accounts
    .filter(
      (a) =>
        a.currency === workspace.homeCurrency &&
        (a.type === "CASH" || a.type === "BANK" || a.type === "WALLET")
    )
    .reduce((sum, a) => sum + a.balance, BigInt(0))

  const recentNonRecurringExpense = transactions
    .filter(
      (tx) =>
        tx.type === "EXPENSE" &&
        !tx.recurringId &&
        formatCalendarDate(tx.date) >= ninetyDaysAgo &&
        formatCalendarDate(tx.date) <= today
    )
    .reduce((sum, tx) => sum + tx.homeAmount, BigInt(0))
  const dailyVariableSpend = recentNonRecurringExpense / BigInt(90)

  const forecastEnd = addDays(today, 90)
  const scheduledFlows = rules.flatMap((rule) => {
    const dates = dueOccurrencesBetween({
      anchorDate: formatCalendarDate(rule.anchorDate),
      frequency: rule.frequency,
      interval: rule.interval,
      endDate: rule.endDate ? formatCalendarDate(rule.endDate) : null,
      fromDate: addDays(today, 1),
      toDate: forecastEnd,
      maxOccurrences: 120,
    })
    return dates.map((date) => ({
      id: rule.id,
      date,
      type: (rule.type === "INCOME" ? "INCOME" : "EXPENSE") as
        "INCOME" | "EXPENSE",
      amount: rule.amount,
      label: rule.name,
    }))
  })

  const forecast = forecastBalance({
    startingBalance: spendingBalance,
    startDate: today,
    days: 90,
    scheduledFlows,
    dailyVariableSpend,
  })

  // Year in review summary
  const yearSamples = samples.filter(
    (s) => s.date >= yearStart && s.date <= today
  )
  const yearIncome = yearSamples
    .filter((s) => s.type === "INCOME")
    .reduce((sum, s) => sum + s.homeAmount, BigInt(0))
  const yearExpense = yearSamples
    .filter((s) => s.type === "EXPENSE")
    .reduce((sum, s) => sum + s.homeAmount, BigInt(0))

  return {
    homeCurrency: workspace.homeCurrency,
    today,
    year: today.slice(0, 4),
    cashFlow,
    topPayees,
    categoryTotals,
    heatmap,
    netWorth: {
      assets,
      liabilities,
      netWorth,
    },
    forecastInput: {
      startingBalance: spendingBalance,
      dailyVariableSpend,
      scheduledFlows,
      rules: rules.map((r) => ({
        id: r.id,
        name: r.name,
        type: r.type,
        amount: r.amount,
        frequency: r.frequency,
      })),
    },
    forecast,
    yearInReview: {
      year: today.slice(0, 4),
      transactionCount: yearSamples.length,
      income: yearIncome,
      expense: yearExpense,
      netSaved: yearIncome - yearExpense,
      topPayee: topPayees[0]?.payeeName ?? null,
      topCategory: categoryTotals[0]?.name ?? null,
    },
  }
}
