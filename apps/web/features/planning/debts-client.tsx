"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { RiAddLine, RiDeleteBinLine } from "@remixicon/react"

import { compareDebtStrategies } from "@budgex/core"
import { AmountInput } from "@/components/amount-input"
import { Money } from "@/components/money"
import { StatCard } from "@/components/stat-card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { createDebtAction, deleteDebtAction } from "./actions"

export interface DebtDto {
  id: string
  name: string
  currency: string
  balance: number
  aprBps: number
  minimumPayment: number
}

export function DebtsClient({
  homeCurrency,
  startDate,
  debts,
}: {
  homeCurrency: string
  startDate: string
  debts: DebtDto[]
}) {
  const router = useRouter()
  const [showCreate, setShowCreate] = React.useState(false)
  const [name, setName] = React.useState("")
  const [balance, setBalance] = React.useState<number | null>(null)
  const [aprPercent, setAprPercent] = React.useState("18")
  const [minPayment, setMinPayment] = React.useState<number | null>(null)
  const [extraMonthly, setExtraMonthly] = React.useState<number | null>(0)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const comparison = React.useMemo(
    () =>
      compareDebtStrategies({
        debts: debts.map((d) => ({
          id: d.id,
          name: d.name,
          balance: BigInt(d.balance),
          aprBps: d.aprBps,
          minimumPayment: BigInt(d.minimumPayment),
        })),
        extraMonthlyPayment: BigInt(Math.max(0, extraMonthly ?? 0)),
        startDate,
      }),
    [debts, extraMonthly, startDate]
  )

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault()
    const apr = Number(aprPercent)
    if (
      !name.trim() ||
      !balance ||
      balance <= 0 ||
      Number.isNaN(apr) ||
      apr < 0
    ) {
      setError("Enter a name, positive balance, and valid APR percentage.")
      return
    }
    setPending(true)
    setError(null)
    const res = await createDebtAction({
      name: name.trim(),
      balance,
      aprPercent: apr,
      minimumPayment: Math.max(0, minPayment ?? 0),
    })
    setPending(false)
    if (!res.ok) {
      setError(res.message ?? "Could not add debt.")
      return
    }
    setName("")
    setBalance(null)
    setMinPayment(null)
    setShowCreate(false)
    router.refresh()
  }

  const totalDebt = debts.reduce((sum, d) => sum + d.balance, 0)

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Debts
          </h1>
          <p className="text-sm text-muted-foreground">
            Compare snowball and avalanche payoff timelines and total interest.
          </p>
        </div>
        <Button onClick={() => setShowCreate((open) => !open)}>
          <RiAddLine className="size-4" aria-hidden />
          {showCreate ? "Close" : "Add debt"}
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
          className="grid gap-4 border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="debt-name">Name</Label>
            <Input
              id="debt-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Credit card"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="debt-balance">Current balance</Label>
            <AmountInput
              id="debt-balance"
              currency={homeCurrency}
              value={balance}
              onValueChange={setBalance}
              placeholder="50000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="debt-apr">APR (%)</Label>
            <Input
              id="debt-apr"
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={aprPercent}
              onChange={(e) => setAprPercent(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="debt-min">Minimum monthly payment</Label>
            <AmountInput
              id="debt-min"
              currency={homeCurrency}
              value={minPayment}
              onValueChange={setMinPayment}
              placeholder="2000"
            />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCreate(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              Save debt
            </Button>
          </div>
        </form>
      ) : null}

      {debts.length > 0 ? (
        <>
          <div className="flex flex-wrap items-end gap-4 border border-border bg-card p-4">
            <div className="w-full max-w-xs space-y-1.5">
              <Label htmlFor="debt-extra">Extra monthly payment</Label>
              <AmountInput
                id="debt-extra"
                currency={homeCurrency}
                value={extraMonthly}
                onValueChange={setExtraMonthly}
                placeholder="0"
              />
            </div>
            <div className="text-sm text-muted-foreground">
              Total balance:{" "}
              <Money
                amountMinor={totalDebt}
                currency={homeCurrency}
                className="font-semibold text-foreground"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <StatCard
              title="Avalanche (highest APR first)"
              value={
                comparison.avalanche.neverPaidOff
                  ? "Never paid off"
                  : `${comparison.avalanche.months} mo · ${comparison.avalanche.payoffDate}`
              }
              hint={
                comparison.avalanche.neverPaidOff
                  ? "Increase your monthly payment above monthly interest."
                  : `Total interest: ${homeCurrency} ${(Number(comparison.avalanche.totalInterest) / 100).toFixed(2)}`
              }
            />
            <StatCard
              title="Snowball (smallest balance first)"
              value={
                comparison.snowball.neverPaidOff
                  ? "Never paid off"
                  : `${comparison.snowball.months} mo · ${comparison.snowball.payoffDate}`
              }
              hint={
                comparison.snowball.neverPaidOff
                  ? "Increase your monthly payment above monthly interest."
                  : `Total interest: ${homeCurrency} ${(Number(comparison.snowball.totalInterest) / 100).toFixed(2)}`
              }
            />
          </div>

          {comparison.interestSaved > BigInt(0) ? (
            <p className="border border-positive/40 bg-positive/10 px-4 py-2 text-sm text-positive">
              Avalanche saves{" "}
              <Money
                amountMinor={Number(comparison.interestSaved)}
                currency={homeCurrency}
                className="font-semibold"
              />{" "}
              in interest
              {comparison.monthsSaved > 0
                ? ` and finishes ${comparison.monthsSaved} month(s) sooner.`
                : "."}
            </p>
          ) : null}
        </>
      ) : null}

      {debts.length === 0 ? (
        <div className="border border-border bg-card p-8 text-center">
          <p className="text-sm font-medium">No debts tracked</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Add loans or credit cards to compare snowball and avalanche payoff
            plans.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-border border border-border bg-card">
          {debts.map((debt) => (
            <div
              key={debt.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div>
                <p className="font-medium">{debt.name}</p>
                <p className="text-xs text-muted-foreground">
                  {(debt.aprBps / 100).toFixed(2)}% APR · Min{" "}
                  <Money
                    amountMinor={debt.minimumPayment}
                    currency={debt.currency}
                  />
                  /mo
                </p>
              </div>
              <div className="flex items-center gap-3">
                <Money
                  amountMinor={debt.balance}
                  currency={debt.currency}
                  className="text-sm font-semibold tabular-nums"
                />
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Delete ${debt.name}`}
                  onClick={async () => {
                    await deleteDebtAction(debt.id)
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
          ))}
        </div>
      )}
    </div>
  )
}
