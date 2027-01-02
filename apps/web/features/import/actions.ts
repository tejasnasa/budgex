"use server"

import { revalidatePath } from "next/cache"
import { headers } from "next/headers"
import { z } from "zod"

import type { RuleOperator } from "@budgex/core"
import type { ActionResult } from "@/features/ledger/types"
import { getActiveContext } from "@/server/context"
import { AppError, UnauthorizedError } from "@/server/errors"
import {
  importCsvTransactions,
  undoImportBatch,
  type CsvColumnMapping,
} from "@/server/services/imports"
import {
  applyRulesToPastTransactions,
  createRule,
  deleteRule,
  previewRuleMatches,
} from "@/server/services/rules"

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

function revalidateData() {
  revalidatePath("/import")
  revalidatePath("/transactions")
  revalidatePath("/dashboard")
  revalidatePath("/budgets")
}

export async function importCsvAction(input: {
  fileName: string
  csvText: string
  accountId: string
  mapping: CsvColumnMapping
}): Promise<
  ActionResult<{
    batchId: string
    duplicateFile: boolean
    importedRows: number
    skippedRows: number
    totalRows: number
  }>
> {
  try {
    const ctx = await requireCtx()
    const result = await importCsvTransactions(ctx, input)
    revalidateData()
    return { ok: true, data: result }
  } catch (error) {
    return handleError(error)
  }
}

export async function undoImportBatchAction(
  batchId: string
): Promise<ActionResult<{ removedTransactions: number }>> {
  try {
    const ctx = await requireCtx()
    const result = await undoImportBatch(ctx, batchId)
    revalidateData()
    return {
      ok: true,
      data: { removedTransactions: result.removedTransactions },
    }
  } catch (error) {
    return handleError(error)
  }
}

export async function createRuleAction(input: {
  name: string
  priority?: number
  field: "payee" | "note"
  operator: RuleOperator
  value: string
  categoryId?: string | null
  payeeName?: string | null
}): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await createRule(ctx, {
      name: input.name,
      priority: input.priority ?? 100,
      condition: {
        field: input.field,
        operator: input.operator,
        value: input.value,
      },
      action: {
        categoryId: input.categoryId || null,
        payeeName: input.payeeName || null,
      },
    })
    revalidateData()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function deleteRuleAction(ruleId: string): Promise<ActionResult> {
  try {
    const ctx = await requireCtx()
    await deleteRule(ctx, ruleId)
    revalidateData()
    return { ok: true }
  } catch (error) {
    return handleError(error)
  }
}

export async function previewRuleMatchesAction(input: {
  field: "payee" | "note"
  operator: RuleOperator
  value: string
}): Promise<ActionResult<{ count: number }>> {
  try {
    const ctx = await requireCtx()
    const result = await previewRuleMatches(ctx, input)
    return { ok: true, data: result }
  } catch (error) {
    return handleError(error)
  }
}

export async function applyRulesAction(): Promise<
  ActionResult<{ updated: number }>
> {
  try {
    const ctx = await requireCtx()
    const result = await applyRulesToPastTransactions(ctx)
    revalidateData()
    return { ok: true, data: result }
  } catch (error) {
    return handleError(error)
  }
}
