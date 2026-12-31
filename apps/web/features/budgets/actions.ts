"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"

import { getActiveContext } from "@/server/context"
import { AppError, UnauthorizedError } from "@/server/errors"
import {
  applyAverageBudgets,
  copyPreviousMonthBudgets,
  deleteBudget,
  upsertBudget,
} from "@/server/services/budgets"
import type { ActionResult } from "@/features/ledger/types"

function handleError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AppError) {
    return { ok: false, message: error.message, fields: error.fields }
  }
  if (error instanceof z.ZodError) {
    return { ok: false, message: "Check the amount and try again." }
  }
  return { ok: false, message: "Something went wrong. Please try again." }
}

function revalidateBudgets() {
  revalidatePath("/budgets")
  revalidatePath("/dashboard")
}

async function requireCtx() {
  const active = await getActiveContext(await headers())
  if (!active) throw new UnauthorizedError()
  return active.ctx
}

export async function upsertBudgetAction(input: {
  categoryId: string
  month: string
  limit: number
  rollover?: boolean
}): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    const parsed = z
      .object({
        categoryId: z.string().min(1),
        month: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
        limit: z
          .number()
          .int()
          .min(0)
          .transform((v) => BigInt(v)),
        rollover: z.boolean().optional(),
      })
      .parse(input)
    await upsertBudget(ctx, parsed)
    revalidateBudgets()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteBudgetAction(
  budgetId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await deleteBudget(ctx, budgetId)
    revalidateBudgets()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function copyLastMonthBudgetsAction(
  month: string
): Promise<ActionResult<{ copied: number }>> {
  try {
    const ctx = await requireCtx()
    const result = await copyPreviousMonthBudgets(ctx, month)
    revalidateBudgets()
    return { ok: true, data: result }
  } catch (error) {
    return handleError(error)
  }
}

export async function applyAverageBudgetsAction(
  month: string,
  monthsBack = 3
): Promise<ActionResult<{ updated: number }>> {
  try {
    const ctx = await requireCtx()
    const result = await applyAverageBudgets(ctx, month, monthsBack)
    revalidateBudgets()
    return { ok: true, data: result }
  } catch (error) {
    return handleError(error)
  }
}
