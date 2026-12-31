"use client"

import * as React from "react"
import { useRouter } from "next/navigation"

import { AmountInput } from "@/components/amount-input"
import { Money } from "@/components/money"
import { ProgressBar, type ProgressTone } from "@/components/progress-bar"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import {
  applyAverageBudgetsAction,
  copyLastMonthBudgetsAction,
  upsertBudgetAction,
} from "./actions"

export interface BudgetLineDto {
  budgetId: string | null
  categoryId: string
  categoryName: string
  groupName: string | null
  hasBudget: boolean
  rollover: boolean
  limit: number
  rolloverIn: number
  effectiveLimit: number
  spent: number
  remaining: number
  percentUsed: number
  status: "under" | "warning" | "over"
}

interface BudgetsClientProps {
  homeCurrency: string
  monthKey: string
  periodStart: string
  periodEnd: string
  totals: {
    budgeted: number
    effectiveLimit: number
    spent: number
    remaining: number
  }
  lines: BudgetLineDto[]
}

function toneForStatus(status: BudgetLineDto["status"]): ProgressTone {
  if (status === "over") return "negative"
  if (status === "warning") return "warning"
  return "positive"
}

export function BudgetsClient({
  homeCurrency,
  monthKey,
  periodStart,
  periodEnd,
  totals,
  lines,
}: BudgetsClientProps) {
  const router = useRouter()
  const [editingId, setEditingId] = React.useState<string | null>(null)
  const [draftLimit, setDraftLimit] = React.useState<number | null>(null)
  const [pendingId, setPendingId] = React.useState<string | null>(null)
  const [templatePending, setTemplatePending] = React.useState(false)
  const [notice, setNotice] = React.useState<string | null>(null)

  async function saveLimit(line: BudgetLineDto) {
    if (draftLimit === null || draftLimit < 0) return
    setPendingId(line.categoryId)
    setNotice(null)
    const res = await upsertBudgetAction({
      categoryId: line.categoryId,
      month: monthKey,
      limit: draftLimit,
      rollover: line.rollover,
    })
    setPendingId(null)
    if (!res.ok) {
      setNotice(res.message ?? "Could not save budget.")
      return
    }
    setEditingId(null)
    router.refresh()
  }

  async function toggleRollover(line: BudgetLineDto, nextRollover: boolean) {
    if (!line.hasBudget || line.limit <= 0) {
      setNotice(`Set a monthly limit for ${line.categoryName} before enabling rollover.`)
      return
    }
    setPendingId(line.categoryId)
    const res = await upsertBudgetAction({
      categoryId: line.categoryId,
      month: monthKey,
      limit: line.limit,
      rollover: nextRollover,
    })
    setPendingId(null)
    if (res.ok) router.refresh()
  }

  async function handleCopyLastMonth() {
    setTemplatePending(true)
    setNotice(null)
    const res = await copyLastMonthBudgetsAction(monthKey)
    setTemplatePending(false)
    if (!res.ok) {
      setNotice(res.message ?? "Could not copy budgets.")
      return
    }
    setNotice(
      res.data?.copied
        ? `Copied ${res.data.copied} budgets from last month.`
        : "No budgets found for last month."
    )
    router.refresh()
  }

  async function handleApplyAverage() {
    setTemplatePending(true)
    setNotice(null)
    const res = await applyAverageBudgetsAction(monthKey, 3)
    setTemplatePending(false)
    if (!res.ok) {
      setNotice(res.message ?? "Could not apply average budgets.")
      return
    }
    setNotice(
      res.data?.updated
        ? `Updated ${res.data.updated} budgets from the 3-month average.`
        : "No recent spending found to average."
    )
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="border border-border bg-card p-5">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Budgeted
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            <Money amountMinor={totals.effectiveLimit} currency={homeCurrency} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {periodStart} to {periodEnd}
          </p>
        </div>
        <div className="border border-border bg-card p-5">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Spent
          </p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            <Money amountMinor={totals.spent} currency={homeCurrency} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Across budgeted categories
          </p>
        </div>
        <div className="border border-border bg-card p-5">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Remaining
          </p>
          <p
            className={`mt-1 text-2xl font-semibold tabular-nums ${
              totals.remaining < 0 ? "text-destructive" : "text-positive"
            }`}
          >
            <Money amountMinor={totals.remaining} currency={homeCurrency} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Rollover included where enabled
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={templatePending}
            onClick={handleCopyLastMonth}
          >
            Copy last month
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={templatePending}
            onClick={handleApplyAverage}
          >
            Use 3-month average
          </Button>
        </div>
        {notice ? (
          <p role="status" className="text-xs text-muted-foreground">
            {notice}
          </p>
        ) : null}
      </div>

      <div className="divide-y divide-border border border-border bg-card">
        {lines.map((line) => {
          const isEditing = editingId === line.categoryId
          return (
            <div
              key={line.categoryId}
              className="flex flex-col gap-3 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{line.categoryName}</p>
                  <p className="text-xs text-muted-foreground">
                    {line.groupName ?? "Uncategorized"}
                    {line.rolloverIn !== 0
                      ? ` · Rollover ${line.rolloverIn > 0 ? "+" : ""}${(
                          line.rolloverIn / 100
                        ).toFixed(0)}`
                      : ""}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div
                    className="flex items-center gap-2 text-xs text-muted-foreground"
                    title={
                      !line.hasBudget || line.limit <= 0
                        ? "Set a monthly limit first"
                        : undefined
                    }
                  >
                    <Switch
                      checked={line.rollover}
                      onCheckedChange={(checked) =>
                        toggleRollover(line, checked)
                      }
                      aria-label={`Rollover for ${line.categoryName}`}
                      disabled={
                        pendingId === line.categoryId ||
                        !line.hasBudget ||
                        line.limit <= 0
                      }
                    />
                    <span>Rollover</span>
                  </div>

                  {isEditing ? (
                    <div className="flex items-center gap-2">
                      <div className="w-32">
                        <AmountInput
                          id={`budget-${line.categoryId}`}
                          aria-label={`Monthly limit for ${line.categoryName}`}
                          value={draftLimit}
                          onValueChange={setDraftLimit}
                          currency={homeCurrency}
                        />
                      </div>
                      <Button
                        size="sm"
                        disabled={pendingId === line.categoryId}
                        onClick={() => saveLimit(line)}
                      >
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setEditingId(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(line.categoryId)
                        setDraftLimit(line.limit)
                      }}
                      className="font-mono text-sm font-medium tabular-nums hover:underline"
                    >
                      {line.hasBudget ? (
                        <Money
                          amountMinor={line.effectiveLimit}
                          currency={homeCurrency}
                        />
                      ) : (
                        <span className="text-muted-foreground">Set limit</span>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {line.hasBudget ? (
                <div className="flex flex-col gap-1">
                  <ProgressBar
                    label={`${line.categoryName} budget progress`}
                    value={line.percentUsed}
                    valueText={`${Math.round(line.percentUsed)}%`}
                    tone={toneForStatus(line.status)}
                  />
                  <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                    <span>
                      Spent{" "}
                      <Money
                        amountMinor={line.spent}
                        currency={homeCurrency}
                      />
                    </span>
                    <span
                      className={
                        line.remaining < 0 ? "text-destructive" : undefined
                      }
                    >
                      {line.remaining < 0 ? "Over by " : "Left "}
                      <Money
                        amountMinor={Math.abs(line.remaining)}
                        currency={homeCurrency}
                      />
                    </span>
                  </div>
                </div>
              ) : line.spent > 0 ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  Spent{" "}
                  <Money amountMinor={line.spent} currency={homeCurrency} /> this
                  period (no limit set)
                </p>
              ) : null}
            </div>
          )
        })}
      </div>
    </div>
  )
}
