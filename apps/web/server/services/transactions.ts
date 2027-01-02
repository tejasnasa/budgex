import { randomUUID } from "node:crypto"

import { isValidCalendarDate } from "@budgex/core"

import type {
  Prisma,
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
  payeeName?: string | null
  note?: string | null
  status?: TransactionStatus
  splits?: TransactionSplitInput[]
  tagIds?: string[]
  tagNames?: string[]
}

export interface CreateTransferInput {
  fromAccountId: string
  toAccountId: string
  amount: bigint
  toAmount?: bigint
  date: string
  note?: string | null
  status?: TransactionStatus
}

export interface UpdateTransactionInput {
  accountId?: string
  amount?: bigint
  date?: string
  note?: string | null
  payeeId?: string | null
  payeeName?: string | null
  status?: TransactionStatus
  splits?: TransactionSplitInput[]
  tagIds?: string[]
  tagNames?: string[]
}

export interface TransactionFilterOptions {
  limit?: number
  cursor?: string | null
  search?: string | null
  accountId?: string | null
  categoryId?: string | null
  tagId?: string | null
  type?: TransactionType | null
  dateFrom?: string | null
  dateTo?: string | null
  minAmount?: bigint | null
  maxAmount?: bigint | null
  includeDeleted?: boolean
}

const TRANSACTION_INCLUDE = {
  splits: { include: { category: true } },
  tags: { include: { tag: true } },
  payee: true,
  account: true,
} satisfies Prisma.TransactionInclude

export function parseCalendarDate(value: string): Date {
  if (!isValidCalendarDate(value)) {
    throw new ValidationError({
      date: /^\d{4}-\d{2}-\d{2}$/.test(value)
        ? "Enter a valid calendar date."
        : "Use a date in YYYY-MM-DD format.",
    })
  }
  return new Date(`${value}T00:00:00.000Z`)
}

export function encodeTransactionCursor(date: Date, id: string): string {
  return `${date.toISOString().slice(0, 10)}_${id}`
}

export function decodeTransactionCursor(
  cursor: string
): { date: Date; id: string } | null {
  const separator = cursor.indexOf("_")
  if (separator <= 0 || separator === cursor.length - 1) return null
  const datePart = cursor.slice(0, separator)
  const idPart = cursor.slice(separator + 1)
  if (!isValidCalendarDate(datePart) || !idPart) return null
  return { date: new Date(`${datePart}T00:00:00.000Z`), id: idPart }
}

async function resolvePayeeId(
  db: Prisma.TransactionClient | ReturnType<typeof getDb>,
  ctx: ServiceContext,
  payeeId?: string | null,
  payeeName?: string | null
): Promise<string | null | undefined> {
  if (payeeName !== undefined && payeeName !== null) {
    const trimmed = payeeName.trim()
    if (!trimmed) return null
    const existing = await db.payee.findFirst({
      where: { workspaceId: ctx.workspaceId, name: trimmed },
      select: { id: true },
    })
    if (existing) return existing.id
    const created = await db.payee.create({
      data: { workspaceId: ctx.workspaceId, name: trimmed },
      select: { id: true },
    })
    return created.id
  }
  if (payeeId === undefined) return undefined
  if (payeeId === null) return null
  const payee = await db.payee.findFirst({
    where: { id: payeeId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!payee) throw new NotFoundError("Payee not found.")
  return payee.id
}

async function resolveTagIds(
  db: Prisma.TransactionClient | ReturnType<typeof getDb>,
  ctx: ServiceContext,
  tagIds?: string[],
  tagNames?: string[]
): Promise<string[] | undefined> {
  if (tagIds === undefined && tagNames === undefined) return undefined
  const resolved = new Set<string>()
  if (tagIds && tagIds.length > 0) {
    const uniqueIds = Array.from(new Set(tagIds))
    const found = await db.tag.findMany({
      where: { id: { in: uniqueIds }, workspaceId: ctx.workspaceId },
      select: { id: true },
    })
    if (found.length !== uniqueIds.length) {
      throw new NotFoundError("Tag not found.")
    }
    for (const tag of found) resolved.add(tag.id)
  }
  if (tagNames && tagNames.length > 0) {
    for (const raw of tagNames) {
      const name = raw.trim()
      if (!name) continue
      const existing = await db.tag.findFirst({
        where: { workspaceId: ctx.workspaceId, name },
        select: { id: true },
      })
      if (existing) {
        resolved.add(existing.id)
      } else {
        const created = await db.tag.create({
          data: { workspaceId: ctx.workspaceId, name },
          select: { id: true },
        })
        resolved.add(created.id)
      }
    }
  }
  return Array.from(resolved)
}

async function validateSplits(
  db: Prisma.TransactionClient | ReturnType<typeof getDb>,
  ctx: ServiceContext,
  type: TransactionType,
  amount: bigint,
  splits: TransactionSplitInput[]
) {
  const isSpendingOrIncome = type === "EXPENSE" || type === "INCOME"
  if (!isSpendingOrIncome) {
    if (splits.length > 0) {
      throw new ValidationError({
        splits: "Transfers and adjustments do not use category splits.",
      })
    }
    return
  }
  if (splits.length === 0) {
    throw new ValidationError({
      splits: "Add at least one category split.",
    })
  }
  const total = splits.reduce((sum, split) => sum + split.amount, BigInt(0))
  if (total !== amount) {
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
  const expectedKind = type === "EXPENSE" ? "EXPENSE" : "INCOME"
  if (categories.some((category) => category.kind !== expectedKind)) {
    throw new ValidationError({
      splits: `Use ${expectedKind.toLowerCase()} categories for this transaction.`,
    })
  }
}

function buildWhereClause(
  ctx: ServiceContext,
  options: TransactionFilterOptions
): Prisma.TransactionWhereInput {
  const andConditions: Prisma.TransactionWhereInput[] = [
    { workspaceId: ctx.workspaceId },
  ]
  if (!options.includeDeleted) {
    andConditions.push({ deletedAt: null })
  }
  if (options.accountId) {
    andConditions.push({ accountId: options.accountId })
  }
  if (options.type) {
    andConditions.push({ type: options.type })
  }
  if (options.categoryId) {
    andConditions.push({ splits: { some: { categoryId: options.categoryId } } })
  }
  if (options.tagId) {
    andConditions.push({ tags: { some: { tagId: options.tagId } } })
  }
  if (options.dateFrom) {
    andConditions.push({ date: { gte: parseCalendarDate(options.dateFrom) } })
  }
  if (options.dateTo) {
    andConditions.push({ date: { lte: parseCalendarDate(options.dateTo) } })
  }
  if (options.minAmount !== undefined && options.minAmount !== null) {
    andConditions.push({ amount: { gte: options.minAmount } })
  }
  if (options.maxAmount !== undefined && options.maxAmount !== null) {
    andConditions.push({ amount: { lte: options.maxAmount } })
  }
  const search = options.search?.trim()
  if (search) {
    andConditions.push({
      OR: [
        { note: { contains: search, mode: "insensitive" } },
        { payee: { name: { contains: search, mode: "insensitive" } } },
        { account: { name: { contains: search, mode: "insensitive" } } },
        {
          splits: {
            some: {
              category: { name: { contains: search, mode: "insensitive" } },
            },
          },
        },
        {
          tags: {
            some: {
              tag: { name: { contains: search, mode: "insensitive" } },
            },
          },
        },
      ],
    })
  }
  if (options.cursor) {
    const decoded = decodeTransactionCursor(options.cursor)
    if (!decoded) {
      throw new ValidationError({ cursor: "Invalid pagination cursor." })
    }
    andConditions.push({
      OR: [
        { date: { lt: decoded.date } },
        { AND: [{ date: decoded.date }, { id: { lt: decoded.id } }] },
      ],
    })
  }

  return { AND: andConditions }
}

export async function queryTransactions(
  ctx: ServiceContext,
  options: TransactionFilterOptions = {}
) {
  const limit = Math.min(Math.max(options.limit ?? 50, 1), 100)
  const where = buildWhereClause(ctx, options)
  const rows = await getDb().transaction.findMany({
    where,
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: limit + 1,
    include: TRANSACTION_INCLUDE,
  })
  const hasMore = rows.length > limit
  const items = hasMore ? rows.slice(0, limit) : rows
  const last = items.at(-1)
  const nextCursor =
    hasMore && last ? encodeTransactionCursor(last.date, last.id) : null
  return { items, nextCursor, hasMore }
}

export async function listTransactions(
  ctx: ServiceContext,
  options: TransactionFilterOptions = {}
) {
  const result = await queryTransactions(ctx, options)
  return result.items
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
    include: TRANSACTION_INCLUDE,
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

  return db.$transaction(async (tx) => {
    const account = await tx.financialAccount.findFirst({
      where: { id: input.accountId, workspaceId: ctx.workspaceId },
    })
    if (!account) throw new NotFoundError("Account not found.")
    const payeeId = await resolvePayeeId(
      tx,
      ctx,
      input.payeeId,
      input.payeeName
    )
    const tagIds = await resolveTagIds(tx, ctx, input.tagIds, input.tagNames)
    const splits = input.splits ?? []
    await validateSplits(tx, ctx, input.type, input.amount, splits)

    const isSpendingOrIncome =
      input.type === "EXPENSE" || input.type === "INCOME"

    return tx.transaction.create({
      data: {
        workspaceId: ctx.workspaceId,
        accountId: input.accountId,
        type: input.type,
        amount: input.amount,
        currency: (input.currency ?? account.currency).toUpperCase(),
        homeAmount: input.homeAmount ?? input.amount,
        date,
        payeeId: payeeId ?? null,
        note: input.note?.trim() || null,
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
        tags:
          tagIds && tagIds.length > 0
            ? {
                create: tagIds.map((tagId) => ({ tagId })),
              }
            : undefined,
      },
      include: TRANSACTION_INCLUDE,
    })
  })
}

export async function createTransfer(
  ctx: ServiceContext,
  input: CreateTransferInput
) {
  assertCanWrite(ctx)
  if (input.fromAccountId === input.toAccountId) {
    throw new ValidationError({
      toAccountId: "Choose a different destination account.",
    })
  }
  if (input.amount <= BigInt(0)) {
    throw new ValidationError({
      amount: "Transfer amount must be greater than zero.",
    })
  }
  const toAmount = input.toAmount ?? input.amount
  if (toAmount <= BigInt(0)) {
    throw new ValidationError({
      toAmount: "Destination amount must be greater than zero.",
    })
  }
  const date = parseCalendarDate(input.date)
  const transferId = randomUUID()
  const note = input.note?.trim() || null
  const status = input.status ?? "POSTED"

  return getDb().$transaction(async (tx) => {
    const [fromAccount, toAccount] = await Promise.all([
      tx.financialAccount.findFirst({
        where: { id: input.fromAccountId, workspaceId: ctx.workspaceId },
      }),
      tx.financialAccount.findFirst({
        where: { id: input.toAccountId, workspaceId: ctx.workspaceId },
      }),
    ])
    if (!fromAccount || !toAccount) {
      throw new NotFoundError("Account not found.")
    }

    const outflow = await tx.transaction.create({
      data: {
        workspaceId: ctx.workspaceId,
        accountId: fromAccount.id,
        type: "TRANSFER",
        amount: -input.amount,
        currency: fromAccount.currency,
        homeAmount: -input.amount,
        date,
        note: note ?? `Transfer to ${toAccount.name}`,
        status,
        transferId,
        createdById: ctx.userId,
      },
      include: TRANSACTION_INCLUDE,
    })

    const inflow = await tx.transaction.create({
      data: {
        workspaceId: ctx.workspaceId,
        accountId: toAccount.id,
        type: "TRANSFER",
        amount: toAmount,
        currency: toAccount.currency,
        homeAmount: toAmount,
        date,
        note: note ?? `Transfer from ${fromAccount.name}`,
        status,
        transferId,
        createdById: ctx.userId,
      },
      include: TRANSACTION_INCLUDE,
    })

    return { transferId, outflow, inflow }
  })
}

export async function updateTransaction(
  ctx: ServiceContext,
  transactionId: string,
  input: UpdateTransactionInput
) {
  assertCanWrite(ctx)
  return getDb().$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({
      where: {
        id: transactionId,
        workspaceId: ctx.workspaceId,
        deletedAt: null,
      },
      include: { splits: true },
    })
    if (!existing) throw new NotFoundError("Transaction not found.")

    if (input.accountId !== undefined) {
      const account = await tx.financialAccount.findFirst({
        where: { id: input.accountId, workspaceId: ctx.workspaceId },
        select: { id: true },
      })
      if (!account) throw new NotFoundError("Account not found.")
    }

    const payeeId = await resolvePayeeId(
      tx,
      ctx,
      input.payeeId,
      input.payeeName
    )
    const tagIds = await resolveTagIds(tx, ctx, input.tagIds, input.tagNames)
    const nextAmount = input.amount ?? existing.amount
    const nextDate =
      input.date !== undefined ? parseCalendarDate(input.date) : existing.date

    if (
      input.amount !== undefined &&
      existing.type !== "ADJUSTMENT" &&
      existing.type !== "TRANSFER"
    ) {
      if (input.amount <= BigInt(0)) {
        throw new ValidationError({
          amount: "Amount must be greater than zero.",
        })
      }
    }

    if (input.splits !== undefined) {
      await validateSplits(tx, ctx, existing.type, nextAmount, input.splits)
      await tx.transactionSplit.deleteMany({
        where: { transactionId: existing.id },
      })
      if (input.splits.length > 0) {
        await tx.transactionSplit.createMany({
          data: input.splits.map((split) => ({
            transactionId: existing.id,
            categoryId: split.categoryId,
            amount: split.amount,
          })),
        })
      }
    } else if (
      input.amount !== undefined &&
      (existing.type === "EXPENSE" || existing.type === "INCOME")
    ) {
      if (existing.splits.length === 1) {
        await tx.transactionSplit.update({
          where: { id: existing.splits[0]!.id },
          data: { amount: nextAmount },
        })
      } else {
        throw new ValidationError({
          splits: "Update the splits so they add up to the new amount.",
        })
      }
    }

    if (tagIds !== undefined) {
      await tx.transactionTag.deleteMany({
        where: { transactionId: existing.id },
      })
      if (tagIds.length > 0) {
        await tx.transactionTag.createMany({
          data: tagIds.map((tagId) => ({
            transactionId: existing.id,
            tagId,
          })),
        })
      }
    }

    return tx.transaction.update({
      where: { id: existing.id },
      data: {
        ...(input.accountId !== undefined
          ? { accountId: input.accountId }
          : {}),
        ...(input.amount !== undefined
          ? { amount: nextAmount, homeAmount: nextAmount }
          : {}),
        ...(input.date !== undefined ? { date: nextDate } : {}),
        ...(input.note !== undefined
          ? { note: input.note?.trim() || null }
          : {}),
        ...(payeeId !== undefined ? { payeeId } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
      include: TRANSACTION_INCLUDE,
    })
  })
}

export async function deleteTransaction(
  ctx: ServiceContext,
  transactionId: string
) {
  assertCanWrite(ctx)
  return getDb().$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({
      where: {
        id: transactionId,
        workspaceId: ctx.workspaceId,
        deletedAt: null,
      },
      select: { id: true, transferId: true },
    })
    if (!existing) throw new NotFoundError("Transaction not found.")
    const now = new Date()
    if (existing.transferId) {
      await tx.transaction.updateMany({
        where: {
          workspaceId: ctx.workspaceId,
          transferId: existing.transferId,
          deletedAt: null,
        },
        data: { deletedAt: now },
      })
    } else {
      await tx.transaction.update({
        where: { id: existing.id },
        data: { deletedAt: now },
      })
    }
    return { id: transactionId, deleted: true }
  })
}

export async function restoreTransaction(
  ctx: ServiceContext,
  transactionId: string
) {
  assertCanWrite(ctx)
  return getDb().$transaction(async (tx) => {
    const existing = await tx.transaction.findFirst({
      where: {
        id: transactionId,
        workspaceId: ctx.workspaceId,
        deletedAt: { not: null },
      },
      select: { id: true, transferId: true },
    })
    if (!existing) throw new NotFoundError("Transaction not found.")
    if (existing.transferId) {
      await tx.transaction.updateMany({
        where: {
          workspaceId: ctx.workspaceId,
          transferId: existing.transferId,
        },
        data: { deletedAt: null },
      })
    } else {
      await tx.transaction.update({
        where: { id: existing.id },
        data: { deletedAt: null },
      })
    }
    return tx.transaction.findFirstOrThrow({
      where: { id: existing.id, workspaceId: ctx.workspaceId },
      include: TRANSACTION_INCLUDE,
    })
  })
}

export async function duplicateTransaction(
  ctx: ServiceContext,
  transactionId: string,
  date?: string
) {
  assertCanWrite(ctx)
  const existing = await getTransaction(ctx, transactionId)
  if (existing.type === "TRANSFER") {
    throw new ValidationError({
      type: "Create a new transfer instead of duplicating one side.",
    })
  }
  const targetDate = date ?? existing.date.toISOString().slice(0, 10)
  return createTransaction(ctx, {
    accountId: existing.accountId,
    type: existing.type,
    amount: existing.amount,
    currency: existing.currency,
    homeAmount: existing.homeAmount,
    date: targetDate,
    payeeId: existing.payeeId,
    note: existing.note,
    status: existing.status,
    splits: existing.splits.map((split) => ({
      categoryId: split.categoryId,
      amount: split.amount,
    })),
    tagIds: existing.tags.map((item) => item.tagId),
  })
}

export async function bulkUpdateTransactions(
  ctx: ServiceContext,
  input: {
    ids: string[]
    accountId?: string
    categoryId?: string
    status?: TransactionStatus
    delete?: boolean
  }
) {
  assertCanWrite(ctx)
  const ids = Array.from(new Set(input.ids))
  if (ids.length === 0) {
    throw new ValidationError({ ids: "Select at least one transaction." })
  }

  return getDb().$transaction(async (tx) => {
    const existing = await tx.transaction.findMany({
      where: {
        id: { in: ids },
        workspaceId: ctx.workspaceId,
        deletedAt: null,
      },
      select: { id: true, type: true, amount: true, transferId: true },
    })
    if (existing.length === 0) {
      throw new NotFoundError("No matching transactions found.")
    }

    if (input.delete) {
      const now = new Date()
      const transferIds = existing
        .map((row) => row.transferId)
        .filter((id): id is string => Boolean(id))
      await tx.transaction.updateMany({
        where: {
          workspaceId: ctx.workspaceId,
          deletedAt: null,
          OR: [
            { id: { in: existing.map((row) => row.id) } },
            ...(transferIds.length > 0
              ? [{ transferId: { in: transferIds } }]
              : []),
          ],
        },
        data: { deletedAt: now },
      })
      return { updated: existing.length }
    }

    if (input.accountId !== undefined) {
      const account = await tx.financialAccount.findFirst({
        where: { id: input.accountId, workspaceId: ctx.workspaceId },
        select: { id: true },
      })
      if (!account) throw new NotFoundError("Account not found.")
    }

    if (input.categoryId !== undefined) {
      const category = await tx.category.findFirst({
        where: { id: input.categoryId, workspaceId: ctx.workspaceId },
        select: { id: true, kind: true },
      })
      if (!category) throw new NotFoundError("Category not found.")

      for (const row of existing) {
        if (row.type !== category.kind) continue
        await tx.transactionSplit.deleteMany({
          where: { transactionId: row.id },
        })
        await tx.transactionSplit.create({
          data: {
            transactionId: row.id,
            categoryId: category.id,
            amount: row.amount,
          },
        })
      }
    }

    if (input.accountId !== undefined || input.status !== undefined) {
      await tx.transaction.updateMany({
        where: {
          id: { in: existing.map((row) => row.id) },
          workspaceId: ctx.workspaceId,
          deletedAt: null,
        },
        data: {
          ...(input.accountId !== undefined
            ? { accountId: input.accountId }
            : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
        },
      })
    }

    return { updated: existing.length }
  })
}
