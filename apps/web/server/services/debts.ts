import { compareDebtStrategies, todayInTimezone } from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ValidationError } from "@/server/errors"

export async function listDebts(ctx: ServiceContext) {
  return getDb().debt.findMany({
    where: { workspaceId: ctx.workspaceId },
    include: {
      account: { select: { id: true, name: true, currency: true } },
    },
    orderBy: [{ aprBps: "desc" }, { balance: "asc" }],
  })
}

export async function createDebt(
  ctx: ServiceContext,
  input: {
    name: string
    accountId?: string | null
    currency?: string
    balance: bigint
    aprBps: number
    minimumPayment: bigint
  }
) {
  assertCanWrite(ctx)
  const name = input.name.trim()
  if (!name) throw new ValidationError({ name: "Debt name is required." })
  if (input.balance <= BigInt(0)) {
    throw new ValidationError({ balance: "Balance must be greater than zero." })
  }
  if (input.aprBps < 0 || input.aprBps > 10000) {
    throw new ValidationError({ aprBps: "APR must be between 0% and 100%." })
  }
  if (input.minimumPayment < BigInt(0)) {
    throw new ValidationError({
      minimumPayment: "Minimum payment cannot be negative.",
    })
  }

  const db = getDb()
  const workspace = await db.workspace.findFirst({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")

  if (input.accountId) {
    const account = await db.financialAccount.findFirst({
      where: { id: input.accountId, workspaceId: ctx.workspaceId },
      select: { id: true },
    })
    if (!account) throw new NotFoundError("Account not found.")
  }

  return db.debt.create({
    data: {
      workspaceId: ctx.workspaceId,
      accountId: input.accountId ?? null,
      name,
      currency: (input.currency ?? workspace.homeCurrency).toUpperCase(),
      balance: input.balance,
      aprBps: Math.round(input.aprBps),
      minimumPayment: input.minimumPayment,
    },
  })
}

export async function updateDebt(
  ctx: ServiceContext,
  debtId: string,
  input: {
    name?: string
    balance?: bigint
    aprBps?: number
    minimumPayment?: bigint
  }
) {
  assertCanWrite(ctx)
  const db = getDb()
  const existing = await db.debt.findFirst({
    where: { id: debtId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!existing) throw new NotFoundError("Debt not found.")

  return db.debt.update({
    where: { id: debtId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.balance !== undefined ? { balance: input.balance } : {}),
      ...(input.aprBps !== undefined
        ? { aprBps: Math.round(input.aprBps) }
        : {}),
      ...(input.minimumPayment !== undefined
        ? { minimumPayment: input.minimumPayment }
        : {}),
    },
  })
}

export async function deleteDebt(ctx: ServiceContext, debtId: string) {
  assertCanWrite(ctx)
  const result = await getDb().debt.deleteMany({
    where: { id: debtId, workspaceId: ctx.workspaceId },
  })
  if (result.count === 0) throw new NotFoundError("Debt not found.")
  return { id: debtId, deleted: true }
}

export async function getDebtPlan(
  ctx: ServiceContext,
  extraMonthlyPayment: bigint = BigInt(0),
  referenceDate?: string
) {
  const db = getDb()
  const [workspace, debts] = await Promise.all([
    db.workspace.findFirst({
      where: { id: ctx.workspaceId },
      select: { homeCurrency: true, timezone: true },
    }),
    listDebts(ctx),
  ])
  if (!workspace) throw new NotFoundError("Workspace not found.")

  const startDate = referenceDate ?? todayInTimezone(workspace.timezone)
  const comparison = compareDebtStrategies({
    debts: debts.map((d) => ({
      id: d.id,
      name: d.name,
      balance: d.balance,
      aprBps: d.aprBps,
      minimumPayment: d.minimumPayment,
    })),
    extraMonthlyPayment,
    startDate,
  })

  return {
    homeCurrency: workspace.homeCurrency,
    startDate,
    extraMonthlyPayment,
    debts,
    comparison,
  }
}
