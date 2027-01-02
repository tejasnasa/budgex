"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  RiAddLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiPauseLine,
  RiPlayLine,
} from "@remixicon/react"

import { AmountInput } from "@/components/amount-input"
import { Money } from "@/components/money"
import { ProgressBar } from "@/components/progress-bar"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  addGoalContributionAction,
  createGoalAction,
  deleteGoalAction,
  updateGoalStatusAction,
} from "./actions"

export interface GoalDto {
  id: string
  name: string
  currency: string
  targetAmount: number
  contributedAmount: number
  remainingAmount: number
  percentComplete: number
  isMet: boolean
  deadline: string | null
  projectedDate: string | null
  plannedMonthly: number
  roundUpMultiple: number
  status: "ACTIVE" | "PAUSED" | "COMPLETED"
  note: string | null
}

export function GoalsClient({
  homeCurrency,
  today,
  goals,
}: {
  homeCurrency: string
  today: string
  goals: GoalDto[]
}) {
  const router = useRouter()
  const [name, setName] = React.useState("")
  const [target, setTarget] = React.useState<number | null>(null)
  const [deadline, setDeadline] = React.useState("")
  const [plannedMonthly, setPlannedMonthly] = React.useState<number | null>(
    null
  )
  const [showCreate, setShowCreate] = React.useState(false)
  const [contribGoalId, setContribGoalId] = React.useState<string | null>(null)
  const [contribAmount, setContribAmount] = React.useState<number | null>(null)
  const [contribDate, setContribDate] = React.useState(today)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim() || !target || target <= 0) {
      setError("Enter a goal name and a target amount greater than zero.")
      return
    }
    setPending(true)
    setError(null)
    const res = await createGoalAction({
      name: name.trim(),
      targetAmount: target,
      deadline: deadline || null,
      plannedMonthly: plannedMonthly ?? 0,
    })
    setPending(false)
    if (!res.ok) {
      setError(res.message ?? "Could not create goal.")
      return
    }
    setName("")
    setTarget(null)
    setDeadline("")
    setPlannedMonthly(null)
    setShowCreate(false)
    router.refresh()
  }

  async function handleContribution(goalId: string) {
    if (!contribAmount || contribAmount === 0) return
    setPending(true)
    setError(null)
    const res = await addGoalContributionAction({
      goalId,
      amount: contribAmount,
      date: contribDate,
    })
    setPending(false)
    if (!res.ok) {
      setError(res.message ?? "Could not record contribution.")
      return
    }
    setContribGoalId(null)
    setContribAmount(null)
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Goals
          </h1>
          <p className="text-sm text-muted-foreground">
            Track savings targets, contributions, and projected finish dates.
          </p>
        </div>
        <Button onClick={() => setShowCreate((open) => !open)}>
          <RiAddLine className="size-4" aria-hidden />
          {showCreate ? "Close" : "New goal"}
        </Button>
      </div>

      {error ? (
        <p
          role="alert"
          className="border border-negative/40 bg-negative/10 px-3 py-2 text-sm text-negative"
        >
          {error}
        </p>
      ) : null}

      {showCreate ? (
        <form
          onSubmit={handleCreate}
          className="grid gap-4 border border-border bg-card p-4 sm:grid-cols-2"
        >
          <div className="space-y-1.5">
            <Label htmlFor="goal-name">Goal name</Label>
            <Input
              id="goal-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Emergency fund"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal-target">Target amount</Label>
            <AmountInput
              id="goal-target"
              currency={homeCurrency}
              value={target}
              onValueChange={setTarget}
              placeholder="100000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal-deadline">Deadline (optional)</Label>
            <Input
              id="goal-deadline"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="goal-monthly">
              Planned monthly reserve (optional)
            </Label>
            <AmountInput
              id="goal-monthly"
              currency={homeCurrency}
              value={plannedMonthly}
              onValueChange={setPlannedMonthly}
              placeholder="5000"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCreate(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              Save goal
            </Button>
          </div>
        </form>
      ) : null}

      {goals.length === 0 ? (
        <div className="border border-border bg-card p-8 text-center">
          <p className="text-sm font-medium">No goals yet</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Create your first savings goal to track progress and reserve funds
            in safe-to-spend.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {goals.map((goal) => (
            <section
              key={goal.id}
              className="flex flex-col justify-between gap-4 border border-border bg-card p-4"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-heading text-base font-semibold">
                      {goal.name}
                    </h2>
                    <p className="text-xs tracking-wider text-muted-foreground uppercase">
                      {goal.status}
                      {goal.deadline ? ` · Due ${goal.deadline}` : ""}
                      {goal.projectedDate
                        ? ` · Projected ${goal.projectedDate}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-right tabular-nums">
                    <Money
                      amountMinor={goal.contributedAmount}
                      currency={goal.currency}
                      className="text-sm font-semibold"
                    />
                    <span className="text-xs text-muted-foreground">
                      {" / "}
                      <Money
                        amountMinor={goal.targetAmount}
                        currency={goal.currency}
                      />
                    </span>
                  </div>
                </div>

                <ProgressBar
                  label={
                    goal.isMet
                      ? "Target reached"
                      : `${goal.percentComplete.toFixed(1)}% saved`
                  }
                  value={goal.percentComplete}
                  valueText={`${goal.percentComplete.toFixed(0)}%`}
                  tone={
                    goal.isMet
                      ? "positive"
                      : goal.status === "PAUSED"
                        ? "warning"
                        : "primary"
                  }
                />

                {goal.plannedMonthly > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Monthly reserve in safe-to-spend:{" "}
                    <Money
                      amountMinor={goal.plannedMonthly}
                      currency={goal.currency}
                      className="font-medium text-foreground"
                    />
                  </p>
                ) : null}
              </div>

              {contribGoalId === goal.id ? (
                <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-3">
                  <AmountInput
                    aria-label="Contribution amount"
                    currency={goal.currency}
                    value={contribAmount}
                    onValueChange={setContribAmount}
                    placeholder="5000"
                  />
                  <Input
                    aria-label="Contribution date"
                    type="date"
                    value={contribDate}
                    onChange={(e) => setContribDate(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={pending}
                      onClick={() => handleContribution(goal.id)}
                    >
                      Save
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setContribGoalId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setContribGoalId(goal.id)
                      setContribAmount(null)
                      setContribDate(today)
                    }}
                  >
                    <RiAddLine className="size-4" aria-hidden />
                    Add contribution
                  </Button>
                  <div className="flex items-center gap-1">
                    {goal.status === "ACTIVE" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Pause ${goal.name}`}
                        onClick={async () => {
                          await updateGoalStatusAction(goal.id, "PAUSED")
                          router.refresh()
                        }}
                      >
                        <RiPauseLine className="size-4" aria-hidden />
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Resume ${goal.name}`}
                        onClick={async () => {
                          await updateGoalStatusAction(goal.id, "ACTIVE")
                          router.refresh()
                        }}
                      >
                        <RiPlayLine className="size-4" aria-hidden />
                      </Button>
                    )}
                    {goal.status !== "COMPLETED" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Mark ${goal.name} completed`}
                        onClick={async () => {
                          await updateGoalStatusAction(goal.id, "COMPLETED")
                          router.refresh()
                        }}
                      >
                        <RiCheckLine className="size-4" aria-hidden />
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete ${goal.name}`}
                      onClick={async () => {
                        await deleteGoalAction(goal.id)
                        router.refresh()
                      }}
                    >
                      <RiDeleteBinLine
                        className="size-4 text-negative"
                        aria-hidden
                      />
                    </Button>
                  </div>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
