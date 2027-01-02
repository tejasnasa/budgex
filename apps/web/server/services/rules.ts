import {
  applyRulesToCandidate,
  ruleMatches,
  type RuleOperator,
  type TransactionRuleDefinition,
} from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ValidationError } from "@/server/errors"
import { ensurePayee } from "./payees-tags"

export interface StoredRuleCondition {
  field: "payee" | "note"
  operator: RuleOperator
  value: string
}

export interface StoredRuleAction {
  categoryId?: string | null
  payeeName?: string | null
}

function toDefinition(row: {
  id: string
  priority: number
  active: boolean
  conditions: unknown
  actions: unknown
}): TransactionRuleDefinition {
  const cond = row.conditions as StoredRuleCondition
  const act = row.actions as StoredRuleAction
  return {
    id: row.id,
    priority: row.priority,
    active: row.active,
    condition: {
      field: cond?.field === "note" ? "note" : "payee",
      operator:
        cond?.operator === "equals" || cond?.operator === "startsWith"
          ? cond.operator
          : "contains",
      value: String(cond?.value ?? ""),
    },
    action: {
      categoryId: act?.categoryId ?? null,
      payeeName: act?.payeeName ?? null,
    },
  }
}

export async function listRules(ctx: ServiceContext) {
  const rows = await getDb().rule.findMany({
    where: { workspaceId: ctx.workspaceId },
    orderBy: [{ priority: "asc" }, { createdAt: "asc" }],
  })
  return rows.map((row) => ({
    name: row.name,
    ...toDefinition(row),
  }))
}

export async function createRule(
  ctx: ServiceContext,
  input: {
    name: string
    priority?: number
    active?: boolean
    condition: StoredRuleCondition
    action: StoredRuleAction
  }
) {
  assertCanWrite(ctx)
  const name = input.name.trim()
  if (!name) throw new ValidationError({ name: "Rule name is required." })
  if (!input.condition.value.trim()) {
    throw new ValidationError({ value: "Match text is required." })
  }
  if (!input.action.categoryId && !input.action.payeeName?.trim()) {
    throw new ValidationError({
      action: "Choose a category or a replacement payee name.",
    })
  }

  const db = getDb()
  if (input.action.categoryId) {
    const category = await db.category.findFirst({
      where: { id: input.action.categoryId, workspaceId: ctx.workspaceId },
      select: { id: true },
    })
    if (!category) throw new NotFoundError("Category not found.")
  }

  return db.rule.create({
    data: {
      workspaceId: ctx.workspaceId,
      name,
      priority: input.priority ?? 100,
      active: input.active ?? true,
      conditions: input.condition as object,
      actions: {
        categoryId: input.action.categoryId ?? null,
        payeeName: input.action.payeeName?.trim() || null,
      } as object,
    },
  })
}

export async function deleteRule(ctx: ServiceContext, ruleId: string) {
  assertCanWrite(ctx)
  const result = await getDb().rule.deleteMany({
    where: { id: ruleId, workspaceId: ctx.workspaceId },
  })
  if (result.count === 0) throw new NotFoundError("Rule not found.")
  return { id: ruleId, deleted: true }
}

export async function previewRuleMatches(
  ctx: ServiceContext,
  condition: StoredRuleCondition
) {
  const db = getDb()
  const txs = await db.transaction.findMany({
    where: { workspaceId: ctx.workspaceId, deletedAt: null },
    select: { id: true, note: true, payee: { select: { name: true } } },
    take: 5000,
  })
  const def: TransactionRuleDefinition = {
    id: "preview",
    priority: 1,
    active: true,
    condition,
    action: {},
  }
  let count = 0
  for (const tx of txs) {
    if (
      ruleMatches(def, { payeeName: tx.payee?.name ?? null, note: tx.note })
    ) {
      count += 1
    }
  }
  return { count }
}

export async function applyRulesToPastTransactions(ctx: ServiceContext) {
  assertCanWrite(ctx)
  const db = getDb()
  const [rules, txs] = await Promise.all([
    listRules(ctx),
    db.transaction.findMany({
      where: {
        workspaceId: ctx.workspaceId,
        deletedAt: null,
        type: { in: ["EXPENSE", "INCOME"] },
      },
      include: {
        payee: { select: { name: true } },
        splits: true,
      },
      take: 5000,
    }),
  ])

  let updated = 0
  for (const tx of txs) {
    const result = applyRulesToCandidate(rules, {
      payeeName: tx.payee?.name ?? null,
      note: tx.note,
    })
    if (result.matchedRuleIds.length === 0) continue

    const updateData: { payeeId?: string } = {}
    if (result.payeeName && result.payeeName !== tx.payee?.name) {
      const payee = await ensurePayee(ctx, result.payeeName)
      if (payee) updateData.payeeId = payee.id
    }

    const shouldUpdateCategory =
      Boolean(result.categoryId) &&
      (tx.splits.length === 0 ||
        (tx.splits.length === 1 &&
          tx.splits[0]!.categoryId !== result.categoryId))

    if (Object.keys(updateData).length === 0 && !shouldUpdateCategory) {
      continue
    }

    await db.$transaction(async (trx) => {
      if (Object.keys(updateData).length > 0) {
        await trx.transaction.update({
          where: { id: tx.id },
          data: updateData,
        })
      }
      if (shouldUpdateCategory && result.categoryId) {
        if (tx.splits.length === 1) {
          await trx.transactionSplit.update({
            where: { id: tx.splits[0]!.id },
            data: { categoryId: result.categoryId },
          })
        } else {
          await trx.transactionSplit.create({
            data: {
              transactionId: tx.id,
              categoryId: result.categoryId,
              amount: tx.amount,
            },
          })
        }
      }
    })
    updated += 1
  }

  return { updated }
}
