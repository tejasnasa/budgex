"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"

import { getActiveContext } from "@/server/context"
import { AppError, UnauthorizedError } from "@/server/errors"
import {
  archiveAccount,
  createAccount,
  reconcileAccount,
  updateAccount,
} from "@/server/services/accounts"
import {
  archiveCategory,
  createCategory,
  createCategoryGroup,
  mergeCategories,
  unarchiveCategory,
  updateCategory,
} from "@/server/services/categories"
import { createSavedView, deleteSavedView } from "@/server/services/payees-tags"
import {
  bulkUpdateTransactions,
  createTransaction,
  createTransfer,
  deleteTransaction,
  duplicateTransaction,
  restoreTransaction,
  updateTransaction,
} from "@/server/services/transactions"
import type { ActionResult } from "./types"

function handleError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AppError) {
    return {
      ok: false,
      message: error.message,
      fields: error.fields,
    }
  }
  if (error instanceof z.ZodError) {
    const fields: Record<string, string> = {}
    for (const issue of error.issues) {
      const key = issue.path.join(".") || "form"
      if (!fields[key]) fields[key] = issue.message
    }
    return {
      ok: false,
      message: "Check the highlighted fields and try again.",
      fields,
    }
  }
  return {
    ok: false,
    message: "Something went wrong. Please try again.",
  }
}

function revalidateLedger() {
  revalidatePath("/dashboard")
  revalidatePath("/transactions")
  revalidatePath("/accounts")
}

async function requireContext() {
  const active = await getActiveContext(await headers())
  if (!active) {
    throw new UnauthorizedError()
  }
  return active.ctx
}

const accountTypeSchema = z.enum([
  "CASH",
  "BANK",
  "SAVINGS",
  "CREDIT_CARD",
  "WALLET",
  "INVESTMENT",
  "LOAN",
  "OTHER",
])
const categoryKindSchema = z.enum(["EXPENSE", "INCOME"])
const transactionTypeSchema = z.enum(["EXPENSE", "INCOME"])
const transactionStatusSchema = z.enum(["PENDING", "POSTED"])
const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date in YYYY-MM-DD format.")
const currencySchema = z
  .string()
  .regex(/^[A-Za-z]{3}$/, "Use a three-letter currency code.")
  .transform((value) => value.toUpperCase())
const safeMinorSchema = z
  .number()
  .int()
  .refine((v) => Number.isSafeInteger(v), "Amount is out of range.")
  .transform((v) => BigInt(v))
const positiveMinorSchema = safeMinorSchema.refine(
  (v) => v > BigInt(0),
  "Amount must be greater than zero."
)

export async function createAccountAction(input: {
  name: string
  type: string
  currency?: string
  openingBalance?: number
}): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        name: z.string().trim().min(1, "Enter an account name.").max(80),
        type: accountTypeSchema,
        currency: currencySchema.optional(),
        openingBalance: safeMinorSchema.optional(),
      })
      .parse(input)
    const created = await createAccount(ctx, parsed)
    revalidateLedger()
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    return handleError(error)
  }
}

export async function updateAccountAction(
  accountId: string,
  input: {
    name?: string
    type?: string
    currency?: string
    openingBalance?: number
  }
): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        name: z
          .string()
          .trim()
          .min(1, "Enter an account name.")
          .max(80)
          .optional(),
        type: accountTypeSchema.optional(),
        currency: currencySchema.optional(),
        openingBalance: safeMinorSchema.optional(),
      })
      .parse(input)
    await updateAccount(ctx, accountId, parsed)
    revalidateLedger()
    revalidatePath(`/accounts/${accountId}`)
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function archiveAccountAction(
  accountId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    await archiveAccount(ctx, accountId)
    revalidateLedger()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function reconcileAccountAction(
  accountId: string,
  input: { actualBalance: number; date: string; note?: string }
): Promise<ActionResult<{ difference: number }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        actualBalance: safeMinorSchema,
        date: calendarDateSchema,
        note: z.string().trim().max(500).optional(),
      })
      .parse(input)
    const result = await reconcileAccount(ctx, accountId, parsed)
    revalidateLedger()
    revalidatePath(`/accounts/${accountId}`)
    return { ok: true, data: { difference: Number(result.difference) } }
  } catch (error) {
    return handleError(error)
  }
}

export async function createCategoryGroupAction(
  name: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .string()
      .trim()
      .min(1, "Enter a group name.")
      .max(80)
      .parse(name)
    const created = await createCategoryGroup(ctx, parsed)
    revalidateLedger()
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    return handleError(error)
  }
}

export async function createCategoryAction(input: {
  name: string
  kind: string
  groupId?: string | null
  icon?: string | null
  color?: string | null
}): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        name: z.string().trim().min(1, "Enter a category name.").max(80),
        kind: categoryKindSchema,
        groupId: z.string().min(1).nullable().optional(),
        icon: z.string().trim().max(40).nullable().optional(),
        color: z.string().trim().max(40).nullable().optional(),
      })
      .parse(input)
    const created = await createCategory(ctx, parsed)
    revalidateLedger()
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    return handleError(error)
  }
}

export async function updateCategoryAction(
  categoryId: string,
  input: {
    name?: string
    kind?: string
    groupId?: string | null
    icon?: string | null
    color?: string | null
  }
): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        name: z.string().trim().min(1).max(80).optional(),
        kind: categoryKindSchema.optional(),
        groupId: z.string().min(1).nullable().optional(),
        icon: z.string().trim().max(40).nullable().optional(),
        color: z.string().trim().max(40).nullable().optional(),
      })
      .parse(input)
    await updateCategory(ctx, categoryId, parsed)
    revalidateLedger()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function archiveCategoryAction(
  categoryId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    await archiveCategory(ctx, categoryId)
    revalidateLedger()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function unarchiveCategoryAction(
  categoryId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    await unarchiveCategory(ctx, categoryId)
    revalidateLedger()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function mergeCategoriesAction(
  sourceCategoryId: string,
  targetCategoryId: string
): Promise<ActionResult<{ movedSplits: number }>> {
  try {
    const ctx = await requireContext()
    const result = await mergeCategories(
      ctx,
      sourceCategoryId,
      targetCategoryId
    )
    revalidateLedger()
    return { ok: true, data: { movedSplits: result.movedSplits } }
  } catch (error) {
    return handleError(error)
  }
}

export async function createTransactionAction(input: {
  accountId: string
  type: "EXPENSE" | "INCOME"
  amount: number
  date: string
  payeeName?: string
  note?: string
  status?: "PENDING" | "POSTED"
  splits: Array<{ categoryId: string; amount: number }>
  tagNames?: string[]
}): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        accountId: z.string().min(1, "Choose an account."),
        type: transactionTypeSchema,
        amount: positiveMinorSchema,
        date: calendarDateSchema,
        payeeName: z.string().trim().max(120).optional(),
        note: z.string().trim().max(500).optional(),
        status: transactionStatusSchema.optional(),
        splits: z
          .array(
            z.object({
              categoryId: z.string().min(1, "Choose a category."),
              amount: positiveMinorSchema,
            })
          )
          .min(1, "Add at least one category split."),
        tagNames: z.array(z.string().trim().max(60)).optional(),
      })
      .parse(input)
    const created = await createTransaction(ctx, parsed)
    revalidateLedger()
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    return handleError(error)
  }
}

export async function createTransferAction(input: {
  fromAccountId: string
  toAccountId: string
  amount: number
  toAmount?: number
  date: string
  note?: string
}): Promise<ActionResult<{ transferId: string }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        fromAccountId: z.string().min(1, "Choose a source account."),
        toAccountId: z.string().min(1, "Choose a destination account."),
        amount: positiveMinorSchema,
        toAmount: positiveMinorSchema.optional(),
        date: calendarDateSchema,
        note: z.string().trim().max(500).optional(),
      })
      .parse(input)
    const created = await createTransfer(ctx, parsed)
    revalidateLedger()
    return { ok: true, data: { transferId: created.transferId } }
  } catch (error) {
    return handleError(error)
  }
}

export async function updateTransactionAction(
  transactionId: string,
  input: {
    accountId?: string
    amount?: number
    date?: string
    payeeName?: string | null
    note?: string | null
    status?: "PENDING" | "POSTED"
    splits?: Array<{ categoryId: string; amount: number }>
    tagNames?: string[]
  }
): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        accountId: z.string().min(1).optional(),
        amount: positiveMinorSchema.optional(),
        date: calendarDateSchema.optional(),
        payeeName: z.string().trim().max(120).nullable().optional(),
        note: z.string().trim().max(500).nullable().optional(),
        status: transactionStatusSchema.optional(),
        splits: z
          .array(
            z.object({
              categoryId: z.string().min(1),
              amount: positiveMinorSchema,
            })
          )
          .optional(),
        tagNames: z.array(z.string().trim().max(60)).optional(),
      })
      .parse(input)
    await updateTransaction(ctx, transactionId, parsed)
    revalidateLedger()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteTransactionAction(
  transactionId: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireContext()
    await deleteTransaction(ctx, transactionId)
    revalidateLedger()
    return { ok: true, data: { id: transactionId } }
  } catch (error) {
    return handleError(error)
  }
}

export async function restoreTransactionAction(
  transactionId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    await restoreTransaction(ctx, transactionId)
    revalidateLedger()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function duplicateTransactionAction(
  transactionId: string,
  date?: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireContext()
    const created = await duplicateTransaction(ctx, transactionId, date)
    revalidateLedger()
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    return handleError(error)
  }
}

export async function bulkUpdateTransactionsAction(input: {
  ids: string[]
  accountId?: string
  categoryId?: string
  status?: "PENDING" | "POSTED"
  delete?: boolean
}): Promise<ActionResult<{ updated: number }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        ids: z.array(z.string().min(1)).min(1),
        accountId: z.string().min(1).optional(),
        categoryId: z.string().min(1).optional(),
        status: transactionStatusSchema.optional(),
        delete: z.boolean().optional(),
      })
      .parse(input)
    const result = await bulkUpdateTransactions(ctx, parsed)
    revalidateLedger()
    return { ok: true, data: result }
  } catch (error) {
    return handleError(error)
  }
}

export async function createSavedViewAction(input: {
  name: string
  filters: Record<string, string>
}): Promise<ActionResult<{ id: string }>> {
  try {
    const ctx = await requireContext()
    const parsed = z
      .object({
        name: z.string().trim().min(1, "Enter a name for this view.").max(80),
        filters: z.record(z.string(), z.string()),
      })
      .parse(input)
    const created = await createSavedView(ctx, parsed)
    revalidatePath("/transactions")
    return { ok: true, data: { id: created.id } }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteSavedViewAction(id: string): Promise<ActionResult> {
  try {
    const ctx = await requireContext()
    await deleteSavedView(ctx, id)
    revalidatePath("/transactions")
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}
