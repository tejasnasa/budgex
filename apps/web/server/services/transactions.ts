import type {
  TransactionStatus,
  TransactionType,
} from "@/generated/prisma/client"
import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ValidationError } from "@/server/errors"

export interface TransactionSplitInput {
  categoryId: string
  amount: bigint
}

export interface CreateTransactionInput {
  accountId: string
  type: TransactionType
  amount: bigint
  currency?: string
  homeAmount?: bigint
  date: string
  payeeId?: string | null
  note?: string | null
  status?: TransactionStatus
  splits?: TransactionSplitInput[]
}

export interface UpdateTransactionInput {
  note?: string | null
  payeeId?: string | null
  status?: TransactionStatus
}

export function parseCalendarDate(value: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new ValidationError({ date: "Use a date in YYYY-MM-DD format." })
  }
  const parsed = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ValidationError({ date: "Enter a valid calendar date." })
  }
  return parsed
}

async function assertPayeeInWorkspace(
  ctx: ServiceContext,
  payeeId: string | null | undefined
) {
  if (!payeeId) return
  const payee = await getDb().payee.findFirst({
    where: { id: payeeId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!payee) throw new NotFoundError("Payee not found.")
}

export async function listTransactions(
  ctx: ServiceContext,
  options: { limit?: number } = {}
) {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100)
  return getDb().transaction.findMany({
    where: { workspaceId: ctx.workspaceId, deletedAt: null },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: limit,
    include: {
      splits: { include: { category: true } },
      payee: true,
      account: true,
    },
  })
}

export async function getTransaction(
  ctx: ServiceContext,
  transactionId: string
) {
  const transaction = await getDb().transaction.findFirst({
    where: {
      id: transactionId,
      workspaceId: ctx.workspaceId,
      deletedAt: null,
    },
    include: {
      splits: { include: { category: true } },
      payee: true,
      account: true,
    },
  })
  if (!transaction) throw new NotFoundError("Transaction not found.")
  return transaction
}

export async function createTransaction(
  ctx: ServiceContext,
  input: CreateTransactionInput
) {
  assertCanWrite(ctx)
  if (input.amount <= BigInt(0)) {
    throw new ValidationError({
      amount: "Amount must be greater than zero.",
    })
  }
  const date = parseCalendarDate(input.date)
  const db = getDb()

  const account = await db.financialAccount.findFirst({
    where: { id: input.accountId, workspaceId: ctx.workspaceId },
  })
  if (!account) throw new NotFoundError("Account not found.")
  await assertPayeeInWorkspace(ctx, input.payeeId)

  const isSpendingOrIncome =
    input.type === "EXPENSE" || input.type === "INCOME"
  const splits = input.splits ?? []

  if (isSpendingOrIncome) {
    if (splits.length === 0) {
      throw new ValidationError({
        splits: "Add at least one category split.",
      })
    }
    const total = splits.reduce(
      (sum, split) => sum + split.amount,
      BigInt(0)
    )
    if (total !== input.amount) {
      throw new ValidationError({
        splits: "Splits must add up to the transaction amount.",
      })
    }
    if (splits.some((split) => split.amount <= BigInt(0))) {
      throw new ValidationError({
        splits: "Each split must be greater than zero.",
      })
    }
    const categoryIds = Array.from(new Set(splits.map((s) => s.categoryId)))
    const categories = await db.category.findMany({
      where: { id: { in: categoryIds }, workspaceId: ctx.workspaceId },
      select: { id: true, kind: true },
    })
    if (categories.length !== categoryIds.length) {
      throw new NotFoundError("Category not found.")
    }
    const expectedKind = input.type === "EXPENSE" ? "EXPENSE" : "INCOME"
    if (categories.some((category) => category.kind !== expectedKind)) {
      throw new ValidationError({
        splits: `Use ${expectedKind.toLowerCase()} categories for this transaction.`,
      })
    }
  } else if (splits.length > 0) {
    throw new ValidationError({
      splits: "Transfers and adjustments do not use category splits.",
    })
  }

  return db.transaction.create({
    data: {
      workspaceId: ctx.workspaceId,
      accountId: input.accountId,
      type: input.type,
      amount: input.amount,
      currency: (input.currency ?? account.currency).toUpperCase(),
      homeAmount: input.homeAmount ?? input.amount,
      date,
      payeeId: input.payeeId ?? null,
      note: input.note ?? null,
      status: input.status ?? "POSTED",
      createdById: ctx.userId,
      splits: isSpendingOrIncome
        ? {
            create: splits.map((split) => ({
              categoryId: split.categoryId,
              amount: split.amount,
            })),
          }
        : undefined,
    },
    include: {
      splits: { include: { category: true } },
      payee: true,
      account: true,
    },
  })
}

export async function updateTransaction(
  ctx: ServiceContext,
  transactionId: string,
  input: UpdateTransactionInput
) {
  assertCanWrite(ctx)
  if (input.payeeId !== undefined) {
    await assertPayeeInWorkspace(ctx, input.payeeId)
  }
  const result = await getDb().transaction.updateMany({
    where: {
      id: transactionId,
      workspaceId: ctx.workspaceId,
      deletedAt: null,
    },
    data: {
      ...(input.note !== undefined ? { note: input.note } : {}),
      ...(input.payeeId !== undefined ? { payeeId: input.payeeId } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    },
  })
  if (result.count === 0) throw new NotFoundError("Transaction not found.")
  return getTransaction(ctx, transactionId)
}

export async function deleteTransaction(
  ctx: ServiceContext,
  transactionId: string
) {
  assertCanWrite(ctx)
  const result = await getDb().transaction.updateMany({
    where: {
      id: transactionId,
      workspaceId: ctx.workspaceId,
      deletedAt: null,
    },
    data: { deletedAt: new Date() },
  })
  if (result.count === 0) throw new NotFoundError("Transaction not found.")
  return { id: transactionId, deleted: true }
}
