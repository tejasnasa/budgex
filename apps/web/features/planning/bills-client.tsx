"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  RiAddLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiSkipForwardLine,
} from "@remixicon/react"

import type { RecurringFrequency } from "@budgex/core"
import { AmountInput } from "@/components/amount-input"
import { Money } from "@/components/money"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  confirmSubscriptionAction,
  createRecurringRuleAction,
  deleteRecurringRuleAction,
  deleteSubscriptionAction,
  markBillPaidAction,
  skipBillAction,
} from "./actions"

export interface BillOccurrenceDto {
  id: string
  ruleId: string
  ruleName: string
  type: string
  currency: string
  amount: number
  dueDate: string
  status: "UPCOMING" | "DUE" | "OVERDUE" | "PAID" | "SKIPPED"
  accountName: string
  categoryName: string | null
}

export interface RecurringRuleDto {
  id: string
  name: string
  type: string
  currency: string
  amount: number
  frequency: RecurringFrequency
  anchorDate: string
  autoPost: boolean
  active: boolean
  accountName: string
  categoryName: string | null
}

export interface SubscriptionDto {
  id: string
  payeeName: string
  currency: string
  amount: number
  frequency: RecurringFrequency
  nextDueDate: string | null
  active: boolean
}

export interface SubscriptionSuggestionDto {
  key: string
  payeeName: string
  currency: string
  frequency: RecurringFrequency
  latestAmount: number
  yearlyEstimate: number
  priceIncreased: boolean
  nextExpectedDate: string
  occurrences: number
}

const STATUS_STYLE: Record<BillOccurrenceDto["status"], string> = {
  OVERDUE: "border-negative/50 text-negative",
  DUE: "border-warning/50 text-warning",
  UPCOMING: "border-border text-muted-foreground",
  PAID: "border-positive/50 text-positive",
  SKIPPED: "border-border text-muted-foreground line-through",
}

export function BillsClient({
  homeCurrency,
  today,
  accounts,
  categories,
  bills,
  rules,
  confirmedSubscriptions,
  suggestions,
  yearlySubscriptionTotal,
}: {
  homeCurrency: string
  today: string
  accounts: Array<{ id: string; name: string; currency: string }>
  categories: Array<{ id: string; name: string }>
  bills: BillOccurrenceDto[]
  rules: RecurringRuleDto[]
  confirmedSubscriptions: SubscriptionDto[]
  suggestions: SubscriptionSuggestionDto[]
  yearlySubscriptionTotal: number
}) {
  const router = useRouter()
  const [showCreate, setShowCreate] = React.useState(false)
  const [name, setName] = React.useState("")
  const [amount, setAmount] = React.useState<number | null>(null)
  const [accountId, setAccountId] = React.useState(accounts[0]?.id ?? "")
  const [categoryId, setCategoryId] = React.useState("")
  const [frequency, setFrequency] =
    React.useState<RecurringFrequency>("MONTHLY")
  const [anchorDate, setAnchorDate] = React.useState(today)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  async function handleCreateRule(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim() || !amount || amount <= 0 || !accountId) {
      setError("Enter a name, account, and amount greater than zero.")
      return
    }
    setPending(true)
    setError(null)
    const res = await createRecurringRuleAction({
      name: name.trim(),
      accountId,
      categoryId: categoryId || null,
      amount,
      frequency,
      anchorDate,
    })
    setPending(false)
    if (!res.ok) {
      setError(res.message ?? "Could not create recurring bill.")
      return
    }
    setName("")
    setAmount(null)
    setShowCreate(false)
    router.refresh()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">
            Bills
          </h1>
          <p className="text-sm text-muted-foreground">
            Upcoming recurring bills feed directly into your safe-to-spend
            balance.
          </p>
        </div>
        <Button onClick={() => setShowCreate((open) => !open)}>
          <RiAddLine className="size-4" aria-hidden />
          {showCreate ? "Close" : "New recurring bill"}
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
          onSubmit={handleCreateRule}
          className="grid gap-4 border border-border bg-card p-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          <div className="space-y-1.5">
            <Label htmlFor="bill-name">Bill name</Label>
            <Input
              id="bill-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Rent"
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bill-amount">Amount</Label>
            <AmountInput
              id="bill-amount"
              currency={homeCurrency}
              value={amount}
              onValueChange={setAmount}
              placeholder="15000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bill-date">First / anchor due date</Label>
            <Input
              id="bill-date"
              type="date"
              value={anchorDate}
              onChange={(e) => setAnchorDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bill-account">Account</Label>
            <select
              id="bill-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="h-9 w-full border border-input bg-background px-3 text-sm"
            >
              {accounts.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {acc.name} ({acc.currency})
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bill-category">Category (optional)</Label>
            <select
              id="bill-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="h-9 w-full border border-input bg-background px-3 text-sm"
            >
              <option value="">Uncategorised</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bill-frequency">Frequency</Label>
            <select
              id="bill-frequency"
              value={frequency}
              onChange={(e) =>
                setFrequency(e.target.value as RecurringFrequency)
              }
              className="h-9 w-full border border-input bg-background px-3 text-sm"
            >
              <option value="WEEKLY">Weekly</option>
              <option value="BIWEEKLY">Every two weeks</option>
              <option value="MONTHLY">Monthly</option>
              <option value="QUARTERLY">Quarterly</option>
              <option value="YEARLY">Yearly</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2 lg:col-span-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => setShowCreate(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              Save bill
            </Button>
          </div>
        </form>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-heading text-lg font-semibold">Agenda</h2>
        {bills.length === 0 ? (
          <div className="border border-border bg-card p-6 text-sm text-muted-foreground">
            No bills scheduled in this window. Add a recurring bill to reserve
            it in safe-to-spend.
          </div>
        ) : (
          <div className="divide-y divide-border border border-border bg-card">
            {bills.map((bill) => (
              <div
                key={bill.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{bill.ruleName}</span>
                    <span
                      className={`border px-1.5 py-0.5 text-[11px] tracking-wider uppercase ${STATUS_STYLE[bill.status]}`}
                    >
                      {bill.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {bill.dueDate} · {bill.accountName}
                    {bill.categoryName ? ` · ${bill.categoryName}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Money
                    amountMinor={bill.amount}
                    currency={bill.currency}
                    className="text-sm font-semibold tabular-nums"
                  />
                  {bill.status !== "PAID" && bill.status !== "SKIPPED" ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await markBillPaidAction(bill.id)
                          router.refresh()
                        }}
                      >
                        <RiCheckLine className="size-4" aria-hidden />
                        Mark paid
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Skip ${bill.ruleName}`}
                        onClick={async () => {
                          await skipBillAction(bill.id)
                          router.refresh()
                        }}
                      >
                        <RiSkipForwardLine className="size-4" aria-hidden />
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-heading text-lg font-semibold">
              Subscriptions
            </h2>
            <span className="text-xs text-muted-foreground">
              Yearly estimate:{" "}
              <Money
                amountMinor={yearlySubscriptionTotal}
                currency={homeCurrency}
                className="font-semibold text-foreground"
              />
            </span>
          </div>

          {suggestions.length > 0 ? (
            <div className="space-y-2 border border-border bg-card p-3">
              <p className="text-xs tracking-wider text-muted-foreground uppercase">
                Detected from history
              </p>
              {suggestions.map((s) => (
                <div
                  key={s.key}
                  className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 first:border-t-0 first:pt-0"
                >
                  <div>
                    <p className="text-sm font-medium">
                      {s.payeeName}
                      {s.priceIncreased ? (
                        <span className="ml-2 border border-warning/50 px-1 text-[10px] text-warning uppercase">
                          Price rose
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {s.frequency} · {s.occurrences} charges · next ~
                      {s.nextExpectedDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Money
                      amountMinor={s.latestAmount}
                      currency={s.currency}
                      className="text-sm tabular-nums"
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        await confirmSubscriptionAction({
                          payeeName: s.payeeName,
                          currency: s.currency,
                          amount: s.latestAmount,
                          frequency: s.frequency,
                          nextDueDate: s.nextExpectedDate,
                        })
                        router.refresh()
                      }}
                    >
                      Confirm
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {confirmedSubscriptions.length === 0 ? (
            <div className="border border-border bg-card p-4 text-sm text-muted-foreground">
              No confirmed subscriptions yet.
            </div>
          ) : (
            <div className="divide-y divide-border border border-border bg-card">
              {confirmedSubscriptions.map((sub) => (
                <div
                  key={sub.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium">{sub.payeeName}</p>
                    <p className="text-xs text-muted-foreground">
                      {sub.frequency}
                      {sub.nextDueDate ? ` · Next ${sub.nextDueDate}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Money
                      amountMinor={sub.amount}
                      currency={sub.currency}
                      className="text-sm font-semibold tabular-nums"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${sub.payeeName}`}
                      onClick={async () => {
                        await deleteSubscriptionAction(sub.id)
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
        </section>

        <section className="space-y-3">
          <h2 className="font-heading text-lg font-semibold">
            Recurring Rules
          </h2>
          {rules.length === 0 ? (
            <div className="border border-border bg-card p-4 text-sm text-muted-foreground">
              No recurring rules configured yet.
            </div>
          ) : (
            <div className="divide-y divide-border border border-border bg-card">
              {rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium">{rule.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {rule.frequency} · {rule.accountName} · Starts{" "}
                      {rule.anchorDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Money
                      amountMinor={rule.amount}
                      currency={rule.currency}
                      className="text-sm font-semibold tabular-nums"
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={`Delete rule ${rule.name}`}
                      onClick={async () => {
                        await deleteRecurringRuleAction(rule.id)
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
        </section>
      </div>
    </div>
  )
}
