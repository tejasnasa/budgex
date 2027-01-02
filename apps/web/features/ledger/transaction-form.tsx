"use client"

import * as React from "react"
import { addDays } from "@budgex/core"
import { RiAddLine, RiDeleteBinLine } from "@remixicon/react"

import { AmountInput } from "@/components/amount-input"
import { Money } from "@/components/money"
import { ResponsiveDialog } from "@/components/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  createTransactionAction,
  createTransferAction,
  updateTransactionAction,
} from "./actions"
import type { AccountDto, CategoryDto, PayeeDto, TransactionDto } from "./types"

type EntryMode = "EXPENSE" | "INCOME" | "TRANSFER"

interface SplitDraft {
  categoryId: string
  amount: number | null
}

const LAST_ACCOUNT_KEY = "budgex:lastAccountId"
const LAST_CATEGORY_KEY = "budgex:lastCategoryId"

interface TransactionFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  accounts: AccountDto[]
  categories: CategoryDto[]
  payees?: PayeeDto[]
  today: string
  editing?: TransactionDto | null
  onSaved?: () => void
}

export function TransactionFormDialog(props: TransactionFormDialogProps) {
  if (!props.open) return null
  const formKey = props.editing
    ? `edit-${props.editing.id}`
    : `new-${props.today}`
  return <TransactionFormContent key={formKey} {...props} />
}

function TransactionFormContent({
  open,
  onOpenChange,
  accounts,
  categories,
  payees = [],
  today,
  editing = null,
  onSaved,
}: TransactionFormDialogProps) {
  const [mode, setMode] = React.useState<EntryMode>(() =>
    editing
      ? editing.type === "INCOME"
        ? "INCOME"
        : editing.type === "TRANSFER"
          ? "TRANSFER"
          : "EXPENSE"
      : "EXPENSE"
  )
  const [accountId, setAccountId] = React.useState(() => {
    if (editing) return editing.accountId
    const remembered =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LAST_ACCOUNT_KEY)
        : null
    return (
      accounts.find((a) => a.id === remembered)?.id ?? accounts[0]?.id ?? ""
    )
  })
  const [toAccountId, setToAccountId] = React.useState(() => {
    const first = editing?.accountId ?? accounts[0]?.id ?? ""
    return accounts.find((a) => a.id !== first)?.id ?? first
  })
  const [amount, setAmount] = React.useState<number | null>(() =>
    editing ? Math.abs(editing.amount) : null
  )
  const [date, setDate] = React.useState(() => editing?.date ?? today)
  const [payeeName, setPayeeName] = React.useState(
    () => editing?.payeeName ?? ""
  )
  const [note, setNote] = React.useState(() => editing?.note ?? "")
  const [tagsText, setTagsText] = React.useState(() =>
    editing ? editing.tags.map((t) => t.name).join(", ") : ""
  )
  const status: "POSTED" | "PENDING" = editing?.status ?? "POSTED"
  const [splitEnabled, setSplitEnabled] = React.useState(() =>
    editing ? editing.splits.length > 1 : false
  )
  const [splits, setSplits] = React.useState<SplitDraft[]>(() => {
    if (editing) {
      return editing.splits.map((s) => ({
        categoryId: s.categoryId,
        amount: s.amount,
      }))
    }
    const remembered =
      typeof window !== "undefined"
        ? window.localStorage.getItem(LAST_CATEGORY_KEY)
        : null
    const expenseCats = categories.filter(
      (c) => !c.archivedAt && c.kind === "EXPENSE"
    )
    const defaultCat =
      expenseCats.find((c) => c.id === remembered)?.id ??
      expenseCats[0]?.id ??
      ""
    return defaultCat ? [{ categoryId: defaultCat, amount: null }] : []
  })
  const [error, setError] = React.useState<string | null>(null)
  const [pending, setPending] = React.useState(false)

  const filteredCategories = React.useMemo(
    () =>
      categories.filter(
        (c) =>
          !c.archivedAt &&
          (mode === "INCOME" ? c.kind === "INCOME" : c.kind === "EXPENSE")
      ),
    [categories, mode]
  )

  const selectedAccount =
    accounts.find((a) => a.id === accountId) ?? accounts[0]
  const activeCurrency = selectedAccount?.currency ?? "INR"

  function changeMode(nextMode: EntryMode) {
    setMode(nextMode)
    if (nextMode === "TRANSFER") return
    const matching = categories.filter(
      (c) =>
        !c.archivedAt &&
        (nextMode === "INCOME" ? c.kind === "INCOME" : c.kind === "EXPENSE")
    )
    const firstValid = matching[0]?.id ?? ""
    setSplits(firstValid ? [{ categoryId: firstValid, amount }] : [])
  }

  const splitSum = splits.reduce((sum, row) => sum + (row.amount ?? 0), 0)
  const splitRemaining = (amount ?? 0) - splitSum

  function addSplitRow() {
    const firstCat = filteredCategories[0]?.id ?? ""
    setSplits((prev) => [
      ...prev,
      {
        categoryId: firstCat,
        amount: splitRemaining > 0 ? splitRemaining : null,
      },
    ])
  }

  function removeSplitRow(index: number) {
    setSplits((prev) => prev.filter((_, idx) => idx !== index))
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (amount === null || amount <= 0) {
      setError("Enter an amount greater than zero.")
      return
    }
    setPending(true)
    setError(null)

    const tagNames = tagsText
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)

    if (mode === "TRANSFER" && !editing) {
      const result = await createTransferAction({
        fromAccountId: accountId,
        toAccountId,
        amount,
        date,
        note: note || undefined,
      })
      setPending(false)
      if (!result.ok) {
        setError(result.message ?? "Could not save transfer.")
        return
      }
      onOpenChange(false)
      onSaved?.()
      return
    }

    const finalSplits = splitEnabled
      ? splits.map((row) => ({
          categoryId: row.categoryId,
          amount: row.amount ?? 0,
        }))
      : [
          {
            categoryId:
              splits[0]?.categoryId ?? filteredCategories[0]?.id ?? "",
            amount,
          },
        ]

    if (finalSplits.some((s) => !s.categoryId || s.amount <= 0)) {
      setPending(false)
      setError("Choose a category and positive amount for every split.")
      return
    }

    const result = editing
      ? await updateTransactionAction(editing.id, {
          accountId,
          amount,
          date,
          payeeName: payeeName || null,
          note: note || null,
          status,
          splits:
            editing.type === "EXPENSE" || editing.type === "INCOME"
              ? finalSplits
              : undefined,
          tagNames,
        })
      : await createTransactionAction({
          accountId,
          type: mode === "INCOME" ? "INCOME" : "EXPENSE",
          amount,
          date,
          payeeName: payeeName || undefined,
          note: note || undefined,
          status,
          splits: finalSplits,
          tagNames,
        })

    setPending(false)
    if (!result.ok) {
      setError(result.message ?? "Could not save transaction.")
      return
    }

    if (typeof window !== "undefined") {
      if (accountId) window.localStorage.setItem(LAST_ACCOUNT_KEY, accountId)
      if (finalSplits[0]?.categoryId) {
        window.localStorage.setItem(
          LAST_CATEGORY_KEY,
          finalSplits[0].categoryId
        )
      }
    }

    onOpenChange(false)
    onSaved?.()
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit transaction" : "Add transaction"}
      description={
        mode === "TRANSFER"
          ? "Moves money between accounts without counting as spending or income."
          : "All amounts are stored as exact whole minor units."
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}

        {!editing ? (
          <div className="grid grid-cols-3 border border-border">
            {(["EXPENSE", "INCOME", "TRANSFER"] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => changeMode(item)}
                className={`h-9 text-xs font-medium tracking-wider uppercase transition-colors ${
                  mode === item
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-muted"
                }`}
              >
                {item === "EXPENSE"
                  ? "Expense"
                  : item === "INCOME"
                    ? "Income"
                    : "Transfer"}
              </button>
            ))}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tx-amount">Amount</Label>
            <AmountInput
              id="tx-amount"
              value={amount}
              onValueChange={setAmount}
              currency={activeCurrency}
              placeholder="0.00"
              autoFocus
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="tx-date">Date</Label>
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setDate(today)}
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setDate(addDays(today, -1))}
                  className="text-muted-foreground hover:text-foreground hover:underline"
                >
                  Yesterday
                </button>
              </div>
            </div>
            <Input
              id="tx-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="tx-account">
              {mode === "TRANSFER" ? "From account" : "Account"}
            </Label>
            <select
              id="tx-account"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="h-9 border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              required
            >
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.currency})
                </option>
              ))}
            </select>
          </div>

          {mode === "TRANSFER" ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tx-to-account">To account</Label>
              <select
                id="tx-to-account"
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="h-9 border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                required
              >
                {accounts
                  .filter((a) => a.id !== accountId)
                  .map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name} ({account.currency})
                    </option>
                  ))}
              </select>
            </div>
          ) : !splitEnabled ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="tx-category">Category</Label>
                <button
                  type="button"
                  onClick={() => {
                    setSplitEnabled(true)
                    setSplits((prev) =>
                      prev.length > 0
                        ? [{ ...prev[0]!, amount }]
                        : [
                            {
                              categoryId: filteredCategories[0]?.id ?? "",
                              amount,
                            },
                          ]
                    )
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground hover:underline"
                >
                  Split
                </button>
              </div>
              <select
                id="tx-category"
                value={splits[0]?.categoryId ?? ""}
                onChange={(e) =>
                  setSplits([{ categoryId: e.target.value, amount }])
                }
                className="h-9 border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                required
              >
                {filteredCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
        </div>

        {mode !== "TRANSFER" && splitEnabled ? (
          <div className="flex flex-col gap-2 border border-border bg-muted/30 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium tracking-wider uppercase">
                Splits
              </span>
              <span
                className={`font-mono text-xs tabular-nums ${
                  splitRemaining === 0 ? "text-positive" : "text-destructive"
                }`}
              >
                Remaining:{" "}
                <Money amountMinor={splitRemaining} currency={activeCurrency} />
              </span>
            </div>
            {splits.map((row, index) => (
              <div key={index} className="flex items-start gap-2">
                <select
                  aria-label={`Split ${index + 1} category`}
                  value={row.categoryId}
                  onChange={(e) =>
                    setSplits((prev) =>
                      prev.map((item, idx) =>
                        idx === index
                          ? { ...item, categoryId: e.target.value }
                          : item
                      )
                    )
                  }
                  className="h-9 min-w-0 flex-1 border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {filteredCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
                <div className="w-32 shrink-0">
                  <AmountInput
                    id={`split-amount-${index}`}
                    aria-label={`Split ${index + 1} amount`}
                    value={row.amount}
                    onValueChange={(next) =>
                      setSplits((prev) =>
                        prev.map((item, idx) =>
                          idx === index ? { ...item, amount: next } : item
                        )
                      )
                    }
                    currency={activeCurrency}
                  />
                </div>
                {splits.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Remove split ${index + 1}`}
                    onClick={() => removeSplitRow(index)}
                  >
                    <RiDeleteBinLine className="size-4" />
                  </Button>
                ) : null}
              </div>
            ))}
            <div className="flex items-center justify-between pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={addSplitRow}
              >
                <RiAddLine className="size-4" />
                Add split
              </Button>
              <button
                type="button"
                onClick={() => setSplitEnabled(false)}
                className="text-xs text-muted-foreground hover:text-foreground hover:underline"
              >
                Use single category
              </button>
            </div>
          </div>
        ) : null}

        {mode !== "TRANSFER" ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tx-payee">Payee</Label>
              <Input
                id="tx-payee"
                list="tx-payees-list"
                value={payeeName}
                onChange={(e) => setPayeeName(e.target.value)}
                placeholder="e.g. Third Wave Coffee"
              />
              {payees.length > 0 ? (
                <datalist id="tx-payees-list">
                  {payees.map((payee) => (
                    <option key={payee.id} value={payee.name} />
                  ))}
                </datalist>
              ) : null}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tx-tags">Tags (comma separated)</Label>
              <Input
                id="tx-tags"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
                placeholder="work, reimbursable"
              />
            </div>
          </div>
        ) : null}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="tx-note">Note</Label>
          <Input
            id="tx-note"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={pending || accounts.length === 0}>
            {pending
              ? "Saving..."
              : editing
                ? "Save changes"
                : mode === "TRANSFER"
                  ? "Record transfer"
                  : "Save transaction"}
          </Button>
        </div>
      </form>
    </ResponsiveDialog>
  )
}
