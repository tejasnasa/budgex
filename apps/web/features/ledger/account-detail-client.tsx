"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { RiArrowLeftLine, RiScales3Line } from "@remixicon/react"

import { AmountInput } from "@/components/amount-input"
import { Money } from "@/components/money"
import { ResponsiveDialog } from "@/components/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { reconcileAccountAction } from "./actions"
import {
  ACCOUNT_TYPE_LABELS,
  type AccountDto,
  type TransactionDto,
} from "./types"

interface AccountDetailClientProps {
  account: AccountDto
  transactions: TransactionDto[]
  today: string
}

export function AccountDetailClient({
  account,
  transactions,
  today,
}: AccountDetailClientProps) {
  const router = useRouter()
  const [reconcileOpen, setReconcileOpen] = React.useState(false)
  const [actualBalance, setActualBalance] = React.useState<number | null>(
    account.balance
  )
  const [date, setDate] = React.useState(today)
  const [note, setNote] = React.useState("Reconciliation adjustment")
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const difference =
    actualBalance !== null ? actualBalance - account.balance : 0

  async function submitReconcile(event: React.FormEvent) {
    event.preventDefault()
    if (actualBalance === null) return
    setPending(true)
    setError(null)
    const result = await reconcileAccountAction(account.id, {
      actualBalance,
      date,
      note,
    })
    setPending(false)
    if (!result.ok) {
      setError(result.message ?? "Could not reconcile account.")
      return
    }
    setReconcileOpen(false)
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/accounts"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <RiArrowLeftLine aria-hidden="true" className="size-4" />
          Back to accounts
        </Link>
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setActualBalance(account.balance)
            setDate(today)
            setError(null)
            setReconcileOpen(true)
          }}
        >
          <RiScales3Line aria-hidden="true" className="size-4" />
          Reconcile
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="border border-border bg-card p-5">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Current balance
          </p>
          <p
            className={`mt-1 text-3xl font-semibold tabular-nums ${
              account.balance < 0 ? "text-destructive" : ""
            }`}
          >
            <Money amountMinor={account.balance} currency={account.currency} />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {ACCOUNT_TYPE_LABELS[account.type]} · {account.currency}
          </p>
        </div>

        <div className="border border-border bg-card p-5">
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Opening balance
          </p>
          <p className="mt-1 text-3xl font-semibold tabular-nums">
            <Money
              amountMinor={account.openingBalance}
              currency={account.currency}
            />
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Starting point before recorded transactions
          </p>
        </div>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium tracking-wider text-muted-foreground uppercase">
          Recent activity
        </h2>
        {transactions.length === 0 ? (
          <div className="border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            No transactions recorded for this account yet.
          </div>
        ) : (
          <div className="divide-y divide-border border border-border bg-card">
            {transactions.map((tx) => {
              const signedAmount =
                tx.type === "EXPENSE" ? -tx.amount : tx.amount
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-3 p-3.5"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">
                      {tx.payeeName ?? tx.note ?? tx.type}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {tx.date}
                      {tx.splits[0]?.categoryName
                        ? ` · ${tx.splits.map((s) => s.categoryName).join(", ")}`
                        : tx.type === "TRANSFER"
                          ? " · Transfer"
                          : tx.type === "ADJUSTMENT"
                            ? " · Reconciliation"
                            : ""}
                    </p>
                  </div>
                  <p
                    className={`font-mono text-sm font-medium tabular-nums ${
                      signedAmount > 0 && tx.type === "INCOME"
                        ? "text-positive"
                        : ""
                    }`}
                  >
                    <Money
                      amountMinor={signedAmount}
                      currency={tx.currency}
                      signDisplay="exceptZero"
                    />
                  </p>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <ResponsiveDialog
        open={reconcileOpen}
        onOpenChange={setReconcileOpen}
        title={`Reconcile ${account.name}`}
        description="Compare with your real statement. Any difference is recorded as an adjustment excluded from spending and income."
      >
        <form onSubmit={submitReconcile} className="flex flex-col gap-4">
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="reconcile-actual">Actual balance</Label>
            <AmountInput
              id="reconcile-actual"
              value={actualBalance}
              onValueChange={setActualBalance}
              currency={account.currency}
            />
          </div>
          <div className="border border-border bg-muted/40 p-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Adjustment</span>
              <span className="font-mono font-medium tabular-nums">
                <Money
                  amountMinor={difference}
                  currency={account.currency}
                  signDisplay="exceptZero"
                />
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reconcile-date">Date</Label>
              <Input
                id="reconcile-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="reconcile-note">Note</Label>
              <Input
                id="reconcile-note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setReconcileOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || actualBalance === null}>
              {pending ? "Posting..." : "Post adjustment"}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>
    </div>
  )
}
