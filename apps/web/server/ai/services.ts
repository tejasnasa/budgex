import { z } from "zod"

import { formatCalendarDate, formatMoney } from "@budgex/core"
import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { callDeepSeekJson, isAiConfigured } from "./client"
import {
  detectTransactionOutliers,
  parseQuickEntryDeterministic,
  verifyGroundedNumbers,
} from "./safeguards"

export async function getAiStatus(ctx: ServiceContext) {
  const workspace = await getDb().workspace.findUnique({
    where: { id: ctx.workspaceId },
    select: { aiEnabled: true, homeCurrency: true },
  })
  const startOfDay = new Date()
  startOfDay.setUTCHours(0, 0, 0, 0)
  const usedToday = await getDb().aiUsage.count({
    where: { userId: ctx.userId, createdAt: { gte: startOfDay } },
  })
  return {
    enabled: workspace?.aiEnabled ?? false,
    configured: isAiConfigured(),
    usedToday,
    dailyLimit: 50,
    homeCurrency: workspace?.homeCurrency ?? "INR",
  }
}

export async function setAiEnabled(ctx: ServiceContext, enabled: boolean) {
  if (ctx.role !== "OWNER") {
    throw new AppError(
      "FORBIDDEN",
      403,
      "Only workspace owners can change AI settings."
    )
  }
  await getDb().workspace.update({
    where: { id: ctx.workspaceId },
    data: { aiEnabled: enabled },
  })
  return { enabled }
}

const quickEntrySchema = z.object({
  type: z.enum(["EXPENSE", "INCOME"]),
  amountText: z.string(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  note: z.string(),
  accountHint: z.string().nullable(),
  categoryHint: z.string().nullable(),
})

export async function parseQuickEntry(
  ctx: ServiceContext,
  text: string,
  todayIso: string
) {
  const [accounts, categories] = await Promise.all([
    getDb().financialAccount.findMany({
      where: { workspaceId: ctx.workspaceId, archivedAt: null },
      select: { name: true },
    }),
    getDb().category.findMany({
      where: { workspaceId: ctx.workspaceId, archivedAt: null },
      select: { name: true },
    }),
  ])
  const accountNames = accounts.map((a) => a.name)
  const categoryNames = categories.map((c) => c.name)

  const ai = await callDeepSeekJson(ctx, {
    feature: "type_to_add",
    systemPrompt:
      "Extract a transaction draft as JSON with keys: type (EXPENSE|INCOME), amountText (digits only), date (YYYY-MM-DD), note (short string), accountHint (matching account name or null), categoryHint (matching category name or null).",
    userPrompt: JSON.stringify({ text, todayIso, accountNames, categoryNames }),
    schema: quickEntrySchema,
  })
  if (ai.ok) {
    return { source: "ai" as const, draft: ai.data }
  }
  return {
    source: "fallback" as const,
    draft: parseQuickEntryDeterministic(
      text,
      todayIso,
      accountNames,
      categoryNames
    ),
  }
}

export async function runReadOnlyAskTools(ctx: ServiceContext) {
  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 30)

  const [workspace, recentTx, budgets, goals] = await Promise.all([
    getDb().workspace.findUnique({
      where: { id: ctx.workspaceId },
      select: { homeCurrency: true },
    }),
    getDb().transaction.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        date: { gte: thirtyDaysAgo },
      },
      include: {
        payee: { select: { name: true } },
        splits: { include: { category: { select: { name: true } } } },
      },
      orderBy: [{ date: "desc" }, { id: "desc" }],
      take: 100,
    }),
    getDb().budget.findMany({
      where: { workspaceId: ctx.workspaceId },
      include: { category: { select: { name: true } } },
      take: 20,
    }),
    getDb().goal.findMany({
      where: { workspaceId: ctx.workspaceId, status: "ACTIVE" },
      include: { contributions: { select: { amount: true } } },
      take: 10,
    }),
  ])

  const currency = workspace?.homeCurrency ?? "INR"
  let totalIncome = BigInt(0)
  let totalExpense = BigInt(0)
  for (const tx of recentTx) {
    if (tx.type === "INCOME") totalIncome += tx.homeAmount
    if (tx.type === "EXPENSE") totalExpense += tx.homeAmount
  }

  const categoryTotals = new Map<string, bigint>()
  for (const tx of recentTx) {
    if (tx.type !== "EXPENSE") continue
    for (const s of tx.splits) {
      categoryTotals.set(
        s.category.name,
        (categoryTotals.get(s.category.name) ?? BigInt(0)) + s.amount
      )
    }
  }
  const topCategories = [...categoryTotals.entries()]
    .sort((a, b) => (b[1] > a[1] ? 1 : -1))
    .slice(0, 5)
    .map(([name, amount]) => ({ name, amountMinor: Number(amount) }))

  const outliers = detectTransactionOutliers(
    recentTx
      .filter((tx) => tx.type === "EXPENSE")
      .map((tx) => ({
        id: tx.id,
        date: formatCalendarDate(tx.date),
        payee: tx.payee?.name ?? "Unknown",
        amountMinor: Number(tx.homeAmount),
        categoryName: tx.splits[0]?.category.name ?? "Uncategorized",
      }))
  )

  return {
    currency,
    transactionCount: recentTx.length,
    totalIncomeMinor: Number(totalIncome),
    totalExpenseMinor: Number(totalExpense),
    netMinor: Number(totalIncome - totalExpense),
    topCategories,
    budgetCount: budgets.length,
    activeGoals: goals.map((g) => ({
      name: g.name,
      targetMinor: Number(g.targetAmount),
      savedMinor: g.contributions.reduce((acc, c) => acc + Number(c.amount), 0),
    })),
    outliers,
  }
}

const askAnswerSchema = z.object({
  answer: z.string().min(1).max(1200),
})

export async function askBudgex(ctx: ServiceContext, question: string) {
  const trimmed = question.trim()
  if (!trimmed) {
    throw new AppError("BAD_REQUEST", 400, "Enter a question first.")
  }

  const facts = await runReadOnlyAskTools(ctx)
  const allowedNumbers = [
    facts.transactionCount,
    facts.budgetCount,
    Math.round(facts.totalIncomeMinor / 100),
    Math.round(facts.totalExpenseMinor / 100),
    Math.round(facts.netMinor / 100),
    ...facts.topCategories.map((c) => Math.round(c.amountMinor / 100)),
    ...facts.activeGoals.flatMap((g) => [
      Math.round(g.targetMinor / 100),
      Math.round(g.savedMinor / 100),
    ]),
  ]

  const ai = await callDeepSeekJson(ctx, {
    feature: "ask_budgex",
    systemPrompt:
      'You are Budgex, a personal finance assistant. Answer concisely in JSON { "answer": string }. Only cite numbers from the provided facts JSON.',
    userPrompt: JSON.stringify({ question: trimmed, facts }),
    schema: askAnswerSchema,
  })

  let answer: string
  let source: "ai" | "template" = "template"

  if (ai.ok && verifyGroundedNumbers(ai.data.answer, allowedNumbers).ok) {
    answer = ai.data.answer
    source = "ai"
  } else {
    const top = facts.topCategories[0]
    const parts = [
      `Over the last 30 days (${facts.transactionCount} entries):`,
      `Income ${formatMoney(BigInt(facts.totalIncomeMinor), facts.currency)},`,
      `Spending ${formatMoney(BigInt(facts.totalExpenseMinor), facts.currency)},`,
      `Net ${formatMoney(BigInt(facts.netMinor), facts.currency)}.`,
    ]
    if (top) {
      parts.push(
        `Top category: ${top.name} (${formatMoney(BigInt(top.amountMinor), facts.currency)}).`
      )
    }
    if (facts.outliers.length > 0) {
      parts.push(
        `Flagged ${facts.outliers.length} unusual or duplicate entries.`
      )
    }
    answer = parts.join(" ")
  }

  return {
    question: trimmed,
    answer,
    source,
    citations: [
      {
        label: "30-day income",
        value: formatMoney(BigInt(facts.totalIncomeMinor), facts.currency),
      },
      {
        label: "30-day spending",
        value: formatMoney(BigInt(facts.totalExpenseMinor), facts.currency),
      },
      {
        label: "30-day net",
        value: formatMoney(BigInt(facts.netMinor), facts.currency),
      },
    ],
    outliers: facts.outliers.slice(0, 5),
  }
}
