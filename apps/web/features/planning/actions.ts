"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"

import type { RecurringFrequency } from "@budgex/core"
import type { ActionResult } from "@/features/ledger/types"
import { getActiveContext } from "@/server/context"
import { AppError, UnauthorizedError } from "@/server/errors"
import { createDebt, deleteDebt, updateDebt } from "@/server/services/debts"
import {
  addGoalContribution,
  createGoal,
  deleteGoal,
  updateGoal,
} from "@/server/services/goals"
import {
  confirmSubscription,
  createRecurringRule,
  deleteRecurringRule,
  deleteSubscription,
  markOccurrencePaid,
  skipOccurrence,
} from "@/server/services/recurring"

function handleError<T = undefined>(error: unknown): ActionResult<T> {
  if (error instanceof AppError) {
    return { ok: false, message: error.message, fields: error.fields }
  }
  if (error instanceof z.ZodError) {
    return { ok: false, message: "Check the form fields and try again." }
  }
  return { ok: false, message: "Something went wrong. Please try again." }
}

async function requireCtx() {
  const active = await getActiveContext(await headers())
  if (!active) throw new UnauthorizedError()
  return active.ctx
}

function revalidatePlanning() {
  revalidatePath("/goals")
  revalidatePath("/bills")
  revalidatePath("/debts")
  revalidatePath("/dashboard")
}

// Goals
export async function createGoalAction(input: {
  name: string
  targetAmount: number
  deadline?: string | null
  plannedMonthly?: number
  roundUpMultiple?: number
  note?: string | null
}): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await createGoal(ctx, {
      name: input.name,
      targetAmount: BigInt(Math.round(input.targetAmount)),
      deadline: input.deadline || null,
      plannedMonthly: BigInt(Math.round(input.plannedMonthly ?? 0)),
      roundUpMultiple: BigInt(Math.round(input.roundUpMultiple ?? 0)),
      note: input.note ?? null,
    })
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function updateGoalStatusAction(
  goalId: string,
  status: "ACTIVE" | "PAUSED" | "COMPLETED"
): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await updateGoal(ctx, goalId, { status })
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteGoalAction(goalId: string): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await deleteGoal(ctx, goalId)
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function addGoalContributionAction(input: {
  goalId: string
  amount: number
  date: string
  note?: string | null
}): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await addGoalContribution(ctx, input.goalId, {
      amount: BigInt(Math.round(input.amount)),
      date: input.date,
      note: input.note ?? null,
    })
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

// Recurring & Bills
export async function createRecurringRuleAction(input: {
  name: string
  accountId: string
  categoryId?: string | null
  type?: "EXPENSE" | "INCOME"
  amount: number
  frequency: RecurringFrequency
  anchorDate: string
  autoPost?: boolean
  note?: string | null
}): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await createRecurringRule(ctx, {
      name: input.name,
      accountId: input.accountId,
      categoryId: input.categoryId || null,
      type: input.type ?? "EXPENSE",
      amount: BigInt(Math.round(input.amount)),
      frequency: input.frequency,
      anchorDate: input.anchorDate,
      autoPost: input.autoPost,
      note: input.note ?? null,
    })
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteRecurringRuleAction(
  ruleId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await deleteRecurringRule(ctx, ruleId)
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function markBillPaidAction(
  occurrenceId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await markOccurrencePaid(ctx, occurrenceId)
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function skipBillAction(
  occurrenceId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await skipOccurrence(ctx, occurrenceId)
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function confirmSubscriptionAction(input: {
  payeeName: string
  currency?: string
  amount: number
  frequency?: RecurringFrequency
  nextDueDate?: string | null
}): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await confirmSubscription(ctx, {
      payeeName: input.payeeName,
      currency: input.currency,
      amount: BigInt(Math.round(input.amount)),
      frequency: input.frequency,
      nextDueDate: input.nextDueDate ?? null,
    })
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteSubscriptionAction(
  subscriptionId: string
): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await deleteSubscription(ctx, subscriptionId)
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

// Debts
export async function createDebtAction(input: {
  name: string
  balance: number
  aprPercent: number
  minimumPayment: number
}): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await createDebt(ctx, {
      name: input.name,
      balance: BigInt(Math.round(input.balance)),
      aprBps: Math.round(input.aprPercent * 100),
      minimumPayment: BigInt(Math.round(input.minimumPayment)),
    })
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function updateDebtAction(
  debtId: string,
  input: {
    balance?: number
    aprPercent?: number
    minimumPayment?: number
  }
): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await updateDebt(ctx, debtId, {
      ...(input.balance !== undefined
        ? { balance: BigInt(Math.round(input.balance)) }
        : {}),
      ...(input.aprPercent !== undefined
        ? { aprBps: Math.round(input.aprPercent * 100) }
        : {}),
      ...(input.minimumPayment !== undefined
        ? { minimumPayment: BigInt(Math.round(input.minimumPayment)) }
        : {}),
    })
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteDebtAction(debtId: string): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await deleteDebt(ctx, debtId)
    revalidatePlanning()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}
