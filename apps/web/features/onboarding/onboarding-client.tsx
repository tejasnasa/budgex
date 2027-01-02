"use client"

import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { completeOnboardingAction } from "@/features/settings/account-actions"
import { startDemoWorkspaceAction } from "@/features/workspaces/actions"

export function OnboardingClient(props: {
  initialName: string
  initialCurrency: string
  initialTimezone: string
  initialMonthStartDay: number
}) {
  const [name, setName] = useState(props.initialName)
  const [homeCurrency, setHomeCurrency] = useState(props.initialCurrency)
  const [timezone, setTimezone] = useState(props.initialTimezone)
  const [monthStartDay, setMonthStartDay] = useState(props.initialMonthStartDay)
  const [habitsEnabled, setHabitsEnabled] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()
  const [demoPending, startDemoTransition] = useTransition()

  function handleStartDemo() {
    setError(null)
    startDemoTransition(async () => {
      try {
        await startDemoWorkspaceAction()
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not open the sample ledger."
        )
      }
    })
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        await completeOnboardingAction({
          name,
          homeCurrency,
          timezone,
          monthStartDay,
          habitsEnabled,
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not save setup.")
      }
    })
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 py-4">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Welcome to Budgex
        </h1>
        <p className="text-sm text-muted-foreground">
          Set your home currency, payday cycle, and workspace defaults.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 border border-border p-4 text-sm"
      >
        <label className="block space-y-1">
          <span className="text-xs font-medium">Workspace name</span>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            className="text-base"
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs font-medium">Home currency</span>
            <select
              value={homeCurrency}
              onChange={(e) => setHomeCurrency(e.target.value)}
              className="h-9 w-full border border-input bg-background px-2 text-sm"
            >
              <option value="INR">INR</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
              <option value="JPY">JPY</option>
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium">Month start day</span>
            <Input
              type="number"
              min={1}
              max={31}
              value={String(monthStartDay)}
              onChange={(e) => setMonthStartDay(Number(e.target.value) || 1)}
              className="text-base"
            />
          </label>
        </div>
        <label className="block space-y-1">
          <span className="text-xs font-medium">Timezone</span>
          <Input
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            required
            className="text-base"
          />
        </label>
        <label className="flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={habitsEnabled}
            onChange={(e) => setHabitsEnabled(e.target.checked)}
          />
          Enable optional logging streaks and no-spend day tracking
        </label>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        <Button
          type="submit"
          disabled={isPending || demoPending}
          className="w-full"
        >
          {isPending ? "Saving..." : "Finish setup"}
        </Button>
      </form>

      <div className="border border-dashed border-border p-4 text-sm">
        <p className="font-medium">Just looking around?</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Open a clearly marked sample ledger with realistic transactions,
          budgets and a savings goal. It stays separate from your own records
          and can be deleted in one tap.
        </p>
        <Button
          type="button"
          variant="outline"
          className="mt-3 w-full"
          disabled={isPending || demoPending}
          onClick={handleStartDemo}
        >
          {demoPending ? "Building sample ledger..." : "Explore with demo data"}
        </Button>
      </div>
    </div>
  )
}
