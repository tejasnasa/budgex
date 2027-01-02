import { todayInTimezone } from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { AppError, ForbiddenError } from "@/server/errors"

import { removeStoredFiles } from "./attachments"
import { upsertBudget } from "./budgets"
import { createGoal } from "./goals"
import { createTransaction } from "./transactions"
import { createStarterWorkspace, deleteWorkspacesByIds } from "./workspaces"

function daysBefore(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00.000Z`)
  value.setUTCDate(value.getUTCDate() - days)
  return value.toISOString().slice(0, 10)
}

async function populateDemoWorkspace(
  ctx: ServiceContext,
  homeCurrency: string,
  today: string
) {
  const db = getDb()
  const workspace = await db.workspace.findUniqueOrThrow({
    where: { id: ctx.workspaceId },
  })
  const categories = await db.category.findMany({
    where: { workspaceId: ctx.workspaceId },
    select: { id: true, name: true },
  })
  const categoryId = (name: string) => {
    const category = categories.find((row) => row.name === name)
    if (!category) throw new Error(`Demo category missing: ${name}`)
    return category.id
  }

  const bank = await db.financialAccount.create({
    data: {
      workspaceId: ctx.workspaceId,
      name: "Bank",
      type: "BANK",
      currency: workspace.homeCurrency,
      openingBalance: BigInt(0),
    },
  })
  const cash = await db.financialAccount.findFirstOrThrow({
    where: { workspaceId: ctx.workspaceId, name: "Cash" },
  })

  const entries = [
    {
      accountId: bank.id,
      type: "INCOME" as const,
      amount: BigInt(8500000),
      date: daysBefore(today, 20),
      payeeName: "Acme Studio",
      note: "Monthly salary",
      splits: [{ categoryId: categoryId("Salary"), amount: BigInt(8500000) }],
    },
    {
      accountId: bank.id,
      type: "EXPENSE" as const,
      amount: BigInt(185000),
      date: daysBefore(today, 16),
      payeeName: "Fresh Basket",
      note: "Weekly groceries",
      splits: [{ categoryId: categoryId("Groceries"), amount: BigInt(185000) }],
    },
    {
      accountId: cash.id,
      type: "EXPENSE" as const,
      amount: BigInt(42000),
      date: daysBefore(today, 12),
      payeeName: "Corner Cafe",
      note: "Lunch with the team",
      splits: [{ categoryId: categoryId("Food"), amount: BigInt(42000) }],
    },
    {
      accountId: bank.id,
      type: "EXPENSE" as const,
      amount: BigInt(154000),
      date: daysBefore(today, 9),
      payeeName: "City Power",
      note: "Electricity and internet",
      splits: [{ categoryId: categoryId("Bills"), amount: BigInt(154000) }],
    },
    {
      accountId: cash.id,
      type: "EXPENSE" as const,
      amount: BigInt(9500),
      date: daysBefore(today, 6),
      payeeName: "Metro Card",
      note: "Commute top-up",
      splits: [{ categoryId: categoryId("Transport"), amount: BigInt(9500) }],
    },
    {
      accountId: bank.id,
      type: "EXPENSE" as const,
      amount: BigInt(320000),
      date: daysBefore(today, 4),
      payeeName: "Studio Supply",
      note: "Home desk lamp",
      splits: [{ categoryId: categoryId("Shopping"), amount: BigInt(320000) }],
    },
    {
      accountId: cash.id,
      type: "EXPENSE" as const,
      amount: BigInt(60000),
      date: daysBefore(today, 2),
      payeeName: "Picture House",
      note: "Weekend movie",
      splits: [
        { categoryId: categoryId("Entertainment"), amount: BigInt(60000) },
      ],
    },
  ]

  for (const entry of entries) {
    await createTransaction(ctx, {
      accountId: entry.accountId,
      type: entry.type,
      amount: entry.amount,
      currency: homeCurrency,
      homeAmount: entry.amount,
      date: entry.date,
      payeeName: entry.payeeName,
      note: entry.note,
      splits: entry.splits,
    })
  }

  const month = `${today.slice(0, 7)}-01`
  for (const budget of [
    { category: "Food", limit: BigInt(600000) },
    { category: "Groceries", limit: BigInt(1500000) },
    { category: "Transport", limit: BigInt(400000) },
    { category: "Shopping", limit: BigInt(500000) },
    { category: "Entertainment", limit: BigInt(300000) },
  ]) {
    await upsertBudget(ctx, {
      categoryId: categoryId(budget.category),
      month,
      limit: budget.limit,
    })
  }

  await createGoal(ctx, {
    name: "Emergency fund",
    targetAmount: BigInt(10000000),
    plannedMonthly: BigInt(500000),
    note: "Six months of expenses in the sample ledger.",
  })
}

export async function startDemoWorkspace(
  ctx: ServiceContext
): Promise<{ workspaceId: string; created: boolean }> {
  const db = getDb()
  const existing = await db.member.findFirst({
    where: { userId: ctx.userId, workspace: { isDemo: true } },
    orderBy: { createdAt: "asc" },
    select: { workspaceId: true },
  })
  if (existing) return { workspaceId: existing.workspaceId, created: false }

  const user = await db.user.findUnique({
    where: { id: ctx.userId },
    select: { name: true },
  })
  if (!user) throw new AppError("NOT_FOUND", 404, "User not found.")

  const workspace = await db.$transaction((tx) =>
    createStarterWorkspace(tx, {
      userId: ctx.userId,
      name: "Sample ledger",
      isDemo: true,
      onboardingCompletedAt: new Date(),
    })
  )

  try {
    await populateDemoWorkspace(
      { userId: ctx.userId, workspaceId: workspace.id, role: "OWNER" },
      workspace.homeCurrency,
      todayInTimezone(workspace.timezone)
    )
  } catch (error) {
    await db.$transaction((tx) => deleteWorkspacesByIds(tx, [workspace.id]))
    throw error
  }

  return { workspaceId: workspace.id, created: true }
}

export async function deleteDemoWorkspace(ctx: ServiceContext) {
  if (ctx.role !== "OWNER") {
    throw new ForbiddenError(
      "Only the workspace owner can delete a demo workspace."
    )
  }
  const db = getDb()
  const workspace = await db.workspace.findFirst({
    where: {
      id: ctx.workspaceId,
      isDemo: true,
      members: { some: { userId: ctx.userId } },
    },
    select: { id: true },
  })
  if (!workspace) {
    throw new AppError("NOT_FOUND", 404, "Demo workspace not found.")
  }

  const attachments = await db.attachment.findMany({
    where: { workspaceId: workspace.id },
    select: { storageKey: true },
  })

  await db.$transaction((tx) => deleteWorkspacesByIds(tx, [workspace.id]))
  await removeStoredFiles(attachments.map((row) => row.storageKey))

  const fallback = await db.member.findFirst({
    where: { userId: ctx.userId },
    orderBy: { createdAt: "asc" },
    select: { workspaceId: true },
  })
  return { deleted: true, fallbackWorkspaceId: fallback?.workspaceId ?? null }
}
