import { transactionSignedDelta } from "@budgex/core"

import type { FinancialAccountType } from "@/generated/prisma/client"
import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors"

export interface CreateAccountInput {
  name: string
  type: FinancialAccountType
  currency?: string
  openingBalance?: bigint
}

export interface UpdateAccountInput {
  name?: string
  type?: FinancialAccountType
  currency?: string
  openingBalance?: bigint
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  )
}

export async function listAccounts(
  ctx: ServiceContext,
  options: { includeArchived?: boolean } = {}
) {
  return getDb().financialAccount.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      ...(options.includeArchived ? {} : { archivedAt: null }),
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  })
}

export async function listAccountsWithBalances(
  ctx: ServiceContext,
  options: { includeArchived?: boolean } = {}
) {
  const db = getDb()
  const accounts = await listAccounts(ctx, options)
  if (accounts.length === 0) return []

  const accountIds = accounts.map((account) => account.id)
  const grouped = await db.transaction.groupBy({
    by: ["accountId", "type"],
    where: {
      workspaceId: ctx.workspaceId,
      accountId: { in: accountIds },
      deletedAt: null,
      status: "POSTED",
    },
    _sum: { amount: true },
  })

  const deltaByAccount = new Map<string, bigint>()
  for (const row of grouped) {
    const sum = row._sum.amount ?? BigInt(0)
    const delta = transactionSignedDelta(row.type, sum)
    deltaByAccount.set(
      row.accountId,
      (deltaByAccount.get(row.accountId) ?? BigInt(0)) + delta
    )
  }

  return accounts.map((account) => ({
    ...account,
    balance:
      account.openingBalance + (deltaByAccount.get(account.id) ?? BigInt(0)),
  }))
}

export async function getAccountWithBalance(
  ctx: ServiceContext,
  accountId: string
) {
  const account = await getAccount(ctx, accountId)
  const grouped = await getDb().transaction.groupBy({
    by: ["type"],
    where: {
      workspaceId: ctx.workspaceId,
      accountId: account.id,
      deletedAt: null,
      status: "POSTED",
    },
    _sum: { amount: true },
  })
  const delta = grouped.reduce(
    (sum, row) =>
      sum + transactionSignedDelta(row.type, row._sum.amount ?? BigInt(0)),
    BigInt(0)
  )
  return {
    ...account,
    balance: account.openingBalance + delta,
  }
}

export async function reconcileAccount(
  ctx: ServiceContext,
  accountId: string,
  input: { actualBalance: bigint; date: string; note?: string | null }
) {
  assertCanWrite(ctx)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) {
    throw new ValidationError({ date: "Use a date in YYYY-MM-DD format." })
  }
  const date = new Date(`${input.date}T00:00:00.000Z`)
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== input.date
  ) {
    throw new ValidationError({ date: "Enter a valid calendar date." })
  }

  const account = await getAccountWithBalance(ctx, accountId)
  const difference = input.actualBalance - account.balance
  if (difference === BigInt(0)) {
    return { account, adjustment: null, difference: BigInt(0) }
  }

  const adjustment = await getDb().transaction.create({
    data: {
      workspaceId: ctx.workspaceId,
      accountId: account.id,
      type: "ADJUSTMENT",
      amount: difference,
      currency: account.currency,
      homeAmount: difference,
      date,
      note: input.note?.trim() || "Reconciliation adjustment",
      status: "POSTED",
      createdById: ctx.userId,
    },
  })

  return {
    account: { ...account, balance: input.actualBalance },
    adjustment,
    difference,
  }
}

export async function getAccount(ctx: ServiceContext, accountId: string) {
  const account = await getDb().financialAccount.findFirst({
    where: { id: accountId, workspaceId: ctx.workspaceId },
  })
  if (!account) throw new NotFoundError("Account not found.")
  return account
}

export async function createAccount(
  ctx: ServiceContext,
  input: CreateAccountInput
) {
  assertCanWrite(ctx)
  const workspace = await getDb().workspace.findFirst({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")

  try {
    return await getDb().financialAccount.create({
      data: {
        workspaceId: ctx.workspaceId,
        name: input.name,
        type: input.type,
        currency: (input.currency ?? workspace.homeCurrency).toUpperCase(),
        openingBalance: input.openingBalance ?? BigInt(0),
      },
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("An account with that name already exists.", {
        name: "Use a different account name.",
      })
    }
    throw error
  }
}

export async function updateAccount(
  ctx: ServiceContext,
  accountId: string,
  input: UpdateAccountInput
) {
  assertCanWrite(ctx)
  try {
    const result = await getDb().financialAccount.updateMany({
      where: { id: accountId, workspaceId: ctx.workspaceId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.currency !== undefined
          ? { currency: input.currency.toUpperCase() }
          : {}),
        ...(input.openingBalance !== undefined
          ? { openingBalance: input.openingBalance }
          : {}),
      },
    })
    if (result.count === 0) throw new NotFoundError("Account not found.")
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("An account with that name already exists.", {
        name: "Use a different account name.",
      })
    }
    throw error
  }
  return getAccount(ctx, accountId)
}

export async function archiveAccount(ctx: ServiceContext, accountId: string) {
  assertCanWrite(ctx)
  const result = await getDb().financialAccount.updateMany({
    where: { id: accountId, workspaceId: ctx.workspaceId, archivedAt: null },
    data: { archivedAt: new Date() },
  })
  if (result.count === 0) throw new NotFoundError("Account not found.")
  return { id: accountId, archived: true }
}
