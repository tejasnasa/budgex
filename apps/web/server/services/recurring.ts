import {
  addDays,
  detectSubscriptions,
  dueOccurrencesBetween,
  formatCalendarDate,
  todayInTimezone,
  type RecurringFrequency,
} from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ValidationError } from "@/server/errors"
import { ensurePayee } from "./payees-tags"
import { parseCalendarDate } from "./transactions"

async function workspaceMeta(ctx: ServiceContext) {
  const workspace = await getDb().workspace.findFirst({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true, timezone: true },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")
  return {
    homeCurrency: workspace.homeCurrency,
    today: todayInTimezone(workspace.timezone),
  }
}

export async function listRecurringRules(ctx: ServiceContext) {
  return getDb().recurringRule.findMany({
    where: { workspaceId: ctx.workspaceId },
    include: {
      account: { select: { id: true, name: true, currency: true } },
      category: { select: { id: true, name: true, color: true } },
    },
    orderBy: [{ active: "desc" }, { anchorDate: "asc" }],
  })
}

export async function createRecurringRule(
  ctx: ServiceContext,
  input: {
    name: string
    accountId: string
    categoryId?: string | null
    type?: "EXPENSE" | "INCOME"
    payeeName?: string | null
    amount: bigint
    frequency: RecurringFrequency
    interval?: number
    anchorDate: string
    endDate?: string | null
    autoPost?: boolean
    note?: string | null
  }
) {
  assertCanWrite(ctx)
  const name = input.name.trim()
  if (!name) throw new ValidationError({ name: "Name is required." })
  if (input.amount <= BigInt(0)) {
    throw new ValidationError({ amount: "Amount must be greater than zero." })
  }
  const interval = input.interval ?? 1
  if (!Number.isInteger(interval) || interval < 1) {
    throw new ValidationError({ interval: "Interval must be at least 1." })
  }

  const db = getDb()
  const account = await db.financialAccount.findFirst({
    where: { id: input.accountId, workspaceId: ctx.workspaceId },
    select: { id: true, currency: true },
  })
  if (!account) throw new NotFoundError("Account not found.")

  if (input.categoryId) {
    const category = await db.category.findFirst({
      where: { id: input.categoryId, workspaceId: ctx.workspaceId },
      select: { id: true },
    })
    if (!category) throw new NotFoundError("Category not found.")
  }

  const rule = await db.recurringRule.create({
    data: {
      workspaceId: ctx.workspaceId,
      accountId: account.id,
      categoryId: input.categoryId ?? null,
      type: input.type ?? "EXPENSE",
      name,
      payeeName: input.payeeName?.trim() || name,
      amount: input.amount,
      currency: account.currency,
      frequency: input.frequency,
      interval,
      anchorDate: parseCalendarDate(input.anchorDate),
      endDate: input.endDate ? parseCalendarDate(input.endDate) : null,
      autoPost: Boolean(input.autoPost),
      note: input.note?.trim() || null,
    },
  })

  await syncRecurringOccurrences(ctx, { ruleId: rule.id })
  return rule
}

export async function updateRecurringRule(
  ctx: ServiceContext,
  ruleId: string,
  input: {
    name?: string
    amount?: bigint
    active?: boolean
    autoPost?: boolean
    endDate?: string | null
    categoryId?: string | null
    note?: string | null
  }
) {
  assertCanWrite(ctx)
  const db = getDb()
  const existing = await db.recurringRule.findFirst({
    where: { id: ruleId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!existing) throw new NotFoundError("Recurring rule not found.")
  if (input.amount !== undefined && input.amount <= BigInt(0)) {
    throw new ValidationError({ amount: "Amount must be greater than zero." })
  }

  return db.recurringRule.update({
    where: { id: ruleId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.amount !== undefined ? { amount: input.amount } : {}),
      ...(input.active !== undefined ? { active: input.active } : {}),
      ...(input.autoPost !== undefined ? { autoPost: input.autoPost } : {}),
      ...(input.endDate !== undefined
        ? { endDate: input.endDate ? parseCalendarDate(input.endDate) : null }
        : {}),
      ...(input.categoryId !== undefined
        ? { categoryId: input.categoryId }
        : {}),
      ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
    },
  })
}

export async function deleteRecurringRule(ctx: ServiceContext, ruleId: string) {
  assertCanWrite(ctx)
  const result = await getDb().recurringRule.deleteMany({
    where: { id: ruleId, workspaceId: ctx.workspaceId },
  })
  if (result.count === 0) throw new NotFoundError("Recurring rule not found.")
  return { id: ruleId, deleted: true }
}

/**
 * Idempotently creates occurrence rows for active recurring rules up to
 * `today + lookaheadDays`. Safe to call concurrently thanks to the unique
 * `(ruleId, dueDate)` constraint.
 */
export async function syncRecurringOccurrences(
  ctx: ServiceContext,
  options?: { ruleId?: string; referenceDate?: string; lookaheadDays?: number }
) {
  const { today } = await workspaceMeta(ctx)
  const effectiveToday = options?.referenceDate ?? today
  const toDate = addDays(effectiveToday, options?.lookaheadDays ?? 45)
  const db = getDb()

  const rules = await db.recurringRule.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      active: true,
      ...(options?.ruleId ? { id: options.ruleId } : {}),
    },
  })

  for (const rule of rules) {
    const anchor = formatCalendarDate(rule.anchorDate)
    const endDate = rule.endDate ? formatCalendarDate(rule.endDate) : null
    const dates = dueOccurrencesBetween({
      anchorDate: anchor,
      frequency: rule.frequency,
      interval: rule.interval,
      endDate,
      fromDate: anchor,
      toDate,
      maxOccurrences: 240,
    })

    if (dates.length > 0) {
      await db.recurringOccurrence.createMany({
        data: dates.map((dueDate) => ({
          ruleId: rule.id,
          dueDate: parseCalendarDate(dueDate),
          amount: rule.amount,
          status: dueDate <= effectiveToday ? "DUE" : "UPCOMING",
        })),
        skipDuplicates: true,
      })
    }

    // Auto-post due occurrences when enabled
    if (rule.autoPost && ctx.role !== "VIEWER") {
      const pending = await db.recurringOccurrence.findMany({
        where: {
          ruleId: rule.id,
          status: { in: ["UPCOMING", "DUE"] },
          dueDate: { lte: parseCalendarDate(effectiveToday) },
          transactionId: null,
        },
        orderBy: { dueDate: "asc" },
      })

      for (const occ of pending) {
        await markOccurrencePaidInternal(
          ctx,
          rule,
          occ.id,
          occ.dueDate,
          occ.amount
        )
      }
    }
  }

  return { syncedRules: rules.length, through: toDate }
}

async function markOccurrencePaidInternal(
  ctx: ServiceContext,
  rule: {
    id: string
    accountId: string
    categoryId: string | null
    type: "EXPENSE" | "INCOME" | "TRANSFER" | "ADJUSTMENT"
    name: string
    payeeName: string | null
    currency: string
    note: string | null
  },
  occurrenceId: string,
  dueDate: Date,
  amount: bigint,
  existingTransactionId?: string
) {
  const db = getDb()
  return db.$transaction(async (tx) => {
    const locked = await tx.recurringOccurrence.findFirst({
      where: { id: occurrenceId, ruleId: rule.id },
    })
    if (!locked) throw new NotFoundError("Bill occurrence not found.")
    if (locked.status === "PAID" && locked.transactionId) {
      return locked
    }

    let transactionId = existingTransactionId ?? locked.transactionId
    if (!transactionId) {
      const payee = rule.payeeName
        ? await ensurePayee(ctx, rule.payeeName)
        : null
      const created = await tx.transaction.create({
        data: {
          workspaceId: ctx.workspaceId,
          accountId: rule.accountId,
          type: rule.type === "INCOME" ? "INCOME" : "EXPENSE",
          amount,
          currency: rule.currency,
          homeAmount: amount,
          date: dueDate,
          payeeId: payee?.id ?? null,
          note: rule.note ?? `Recurring: ${rule.name}`,
          status: "POSTED",
          recurringId: rule.id,
          createdById: ctx.userId,
          ...(rule.categoryId
            ? {
                splits: {
                  create: [{ categoryId: rule.categoryId, amount }],
                },
              }
            : {}),
        },
      })
      transactionId = created.id
    }

    return tx.recurringOccurrence.update({
      where: { id: occurrenceId },
      data: {
        status: "PAID",
        transactionId,
        paidAt: new Date(),
      },
    })
  })
}

export async function listBillOccurrences(
  ctx: ServiceContext,
  options?: { from?: string; to?: string; referenceDate?: string }
) {
  const { today } = await workspaceMeta(ctx)
  const effectiveToday = options?.referenceDate ?? today
  const from = options?.from ?? addDays(effectiveToday, -30)
  const to = options?.to ?? addDays(effectiveToday, 45)

  await syncRecurringOccurrences(ctx, {
    referenceDate: effectiveToday,
    lookaheadDays: 60,
  })

  const occurrences = await getDb().recurringOccurrence.findMany({
    where: {
      rule: { workspaceId: ctx.workspaceId },
      dueDate: {
        gte: parseCalendarDate(from),
        lte: parseCalendarDate(to),
      },
    },
    include: {
      rule: {
        include: {
          account: { select: { id: true, name: true, currency: true } },
          category: { select: { id: true, name: true, color: true } },
        },
      },
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }],
  })

  return occurrences.map((occ) => {
    const dueDateStr = formatCalendarDate(occ.dueDate)
    const computedStatus: "UPCOMING" | "DUE" | "OVERDUE" | "PAID" | "SKIPPED" =
      occ.status === "PAID" || occ.status === "SKIPPED"
        ? occ.status
        : dueDateStr < effectiveToday
          ? "OVERDUE"
          : dueDateStr === effectiveToday
            ? "DUE"
            : "UPCOMING"

    return {
      id: occ.id,
      ruleId: occ.ruleId,
      ruleName: occ.rule.name,
      type: occ.rule.type,
      currency: occ.rule.currency,
      amount: occ.amount,
      dueDate: dueDateStr,
      status: computedStatus,
      transactionId: occ.transactionId,
      accountName: occ.rule.account.name,
      categoryName: occ.rule.category?.name ?? null,
    }
  })
}

export async function markOccurrencePaid(
  ctx: ServiceContext,
  occurrenceId: string,
  input?: { transactionId?: string }
) {
  assertCanWrite(ctx)
  const db = getDb()
  const occ = await db.recurringOccurrence.findFirst({
    where: { id: occurrenceId, rule: { workspaceId: ctx.workspaceId } },
    include: { rule: true },
  })
  if (!occ) throw new NotFoundError("Bill occurrence not found.")

  if (input?.transactionId) {
    const tx = await db.transaction.findFirst({
      where: {
        id: input.transactionId,
        workspaceId: ctx.workspaceId,
        deletedAt: null,
      },
      select: { id: true },
    })
    if (!tx) throw new NotFoundError("Transaction not found.")
  }

  return markOccurrencePaidInternal(
    ctx,
    occ.rule,
    occ.id,
    occ.dueDate,
    occ.amount,
    input?.transactionId
  )
}

export async function skipOccurrence(
  ctx: ServiceContext,
  occurrenceId: string
) {
  assertCanWrite(ctx)
  const db = getDb()
  const occ = await db.recurringOccurrence.findFirst({
    where: { id: occurrenceId, rule: { workspaceId: ctx.workspaceId } },
    select: { id: true },
  })
  if (!occ) throw new NotFoundError("Bill occurrence not found.")

  return db.recurringOccurrence.update({
    where: { id: occurrenceId },
    data: { status: "SKIPPED" },
  })
}

export async function getReservedBillsTotal(
  ctx: ServiceContext,
  currency: string,
  startDate: string,
  endDate: string
): Promise<bigint> {
  const occurrences = await getDb().recurringOccurrence.findMany({
    where: {
      status: { in: ["UPCOMING", "DUE"] },
      dueDate: {
        gte: parseCalendarDate(startDate),
        lte: parseCalendarDate(endDate),
      },
      rule: {
        workspaceId: ctx.workspaceId,
        active: true,
        type: "EXPENSE",
        currency: currency.toUpperCase(),
      },
    },
    select: { amount: true },
  })

  return occurrences.reduce((sum, occ) => sum + occ.amount, BigInt(0))
}

export async function listSubscriptions(ctx: ServiceContext) {
  const db = getDb()
  const [confirmed, recentExpenses] = await Promise.all([
    db.subscription.findMany({
      where: { workspaceId: ctx.workspaceId },
      orderBy: [{ active: "desc" }, { payeeName: "asc" }],
    }),
    db.transaction.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        status: "POSTED",
        type: "EXPENSE",
        payeeId: { not: null },
      },
      include: { payee: { select: { name: true } } },
      orderBy: { date: "asc" },
      take: 1000,
    }),
  ])

  const confirmedKeys = new Set(
    confirmed.map((s) => `${s.currency}:${s.payeeName.toLowerCase().trim()}`)
  )

  const detectedAll = detectSubscriptions(
    recentExpenses
      .filter((tx) => tx.payee?.name)
      .map((tx) => ({
        id: tx.id,
        payeeName: tx.payee!.name,
        amount: tx.amount,
        currency: tx.currency,
        date: formatCalendarDate(tx.date),
      }))
  )

  const suggestions = detectedAll.filter(
    (d) =>
      !confirmedKeys.has(`${d.currency}:${d.payeeName.toLowerCase().trim()}`)
  )

  const yearlyTotal = confirmed
    .filter((s) => s.active)
    .reduce((sum, s) => {
      const mult =
        s.frequency === "WEEKLY"
          ? BigInt(52)
          : s.frequency === "MONTHLY"
            ? BigInt(12)
            : s.frequency === "QUARTERLY"
              ? BigInt(4)
              : BigInt(1)
      return sum + s.amount * mult
    }, BigInt(0))

  return {
    confirmed: confirmed.map((s) => ({
      ...s,
      nextDueDate: s.nextDueDate ? formatCalendarDate(s.nextDueDate) : null,
    })),
    suggestions,
    yearlyTotal,
  }
}

export async function confirmSubscription(
  ctx: ServiceContext,
  input: {
    payeeName: string
    currency?: string
    amount: bigint
    frequency?: RecurringFrequency
    nextDueDate?: string | null
  }
) {
  assertCanWrite(ctx)
  const payeeName = input.payeeName.trim()
  if (!payeeName)
    throw new ValidationError({ payeeName: "Payee name is required." })
  if (input.amount <= BigInt(0)) {
    throw new ValidationError({ amount: "Amount must be greater than zero." })
  }
  const { homeCurrency } = await workspaceMeta(ctx)
  const currency = (input.currency ?? homeCurrency).toUpperCase()

  return getDb().subscription.upsert({
    where: {
      workspaceId_payeeName_currency: {
        workspaceId: ctx.workspaceId,
        payeeName,
        currency,
      },
    },
    create: {
      workspaceId: ctx.workspaceId,
      payeeName,
      currency,
      amount: input.amount,
      frequency: input.frequency ?? "MONTHLY",
      nextDueDate: input.nextDueDate
        ? parseCalendarDate(input.nextDueDate)
        : null,
      active: true,
    },
    update: {
      amount: input.amount,
      frequency: input.frequency ?? "MONTHLY",
      nextDueDate: input.nextDueDate
        ? parseCalendarDate(input.nextDueDate)
        : null,
      active: true,
    },
  })
}

export async function deleteSubscription(
  ctx: ServiceContext,
  subscriptionId: string
) {
  assertCanWrite(ctx)
  const result = await getDb().subscription.deleteMany({
    where: { id: subscriptionId, workspaceId: ctx.workspaceId },
  })
  if (result.count === 0) throw new NotFoundError("Subscription not found.")
  return { id: subscriptionId, deleted: true }
}
