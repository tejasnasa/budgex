import { formatCalendarDate, serializeCsv } from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"

export async function exportTransactionsCsv(
  ctx: ServiceContext
): Promise<string> {
  const rows = await getDb().transaction.findMany({
    where: { workspaceId: ctx.workspaceId, deletedAt: null },
    include: {
      account: { select: { name: true } },
      payee: { select: { name: true } },
      splits: { include: { category: { select: { name: true } } } },
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
  })

  return serializeCsv(
    [
      "Date",
      "Type",
      "Account",
      "Payee",
      "Categories",
      "AmountMinor",
      "Currency",
      "Note",
      "Status",
    ],
    rows.map((tx) => [
      formatCalendarDate(tx.date),
      tx.type,
      tx.account.name,
      tx.payee?.name ?? "",
      tx.splits.map((s) => s.category.name).join(" | "),
      tx.type === "EXPENSE" ? `-${tx.amount.toString()}` : tx.amount.toString(),
      tx.currency,
      tx.note ?? "",
      tx.status,
    ])
  )
}

export async function exportWorkspaceJson(
  ctx: ServiceContext
): Promise<string> {
  const db = getDb()
  const [
    workspace,
    accounts,
    categories,
    transactions,
    budgets,
    goals,
    recurringRules,
    debts,
    subscriptions,
    rules,
  ] = await Promise.all([
    db.workspace.findFirst({ where: { id: ctx.workspaceId } }),
    db.financialAccount.findMany({ where: { workspaceId: ctx.workspaceId } }),
    db.category.findMany({ where: { workspaceId: ctx.workspaceId } }),
    db.transaction.findMany({
      where: { workspaceId: ctx.workspaceId, deletedAt: null },
      include: { splits: true, tags: true },
    }),
    db.budget.findMany({ where: { workspaceId: ctx.workspaceId } }),
    db.goal.findMany({
      where: { workspaceId: ctx.workspaceId },
      include: { contributions: true },
    }),
    db.recurringRule.findMany({ where: { workspaceId: ctx.workspaceId } }),
    db.debt.findMany({ where: { workspaceId: ctx.workspaceId } }),
    db.subscription.findMany({ where: { workspaceId: ctx.workspaceId } }),
    db.rule.findMany({ where: { workspaceId: ctx.workspaceId } }),
  ])

  const payload = {
    exportedAt: new Date().toISOString(),
    version: 1,
    workspace,
    accounts,
    categories,
    transactions,
    budgets,
    goals,
    recurringRules,
    debts,
    subscriptions,
    rules,
  }

  return JSON.stringify(
    payload,
    (_key, value) => (typeof value === "bigint" ? value.toString() : value),
    2
  )
}
