"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  RiAddLine,
  RiArchiveLine,
  RiArrowRightLine,
  RiEditLine,
  RiGitMergeLine,
  RiInboxUnarchiveLine,
} from "@remixicon/react"

import { AmountInput } from "@/components/amount-input"
import { Money } from "@/components/money"
import { ResponsiveDialog } from "@/components/responsive-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  archiveAccountAction,
  archiveCategoryAction,
  createAccountAction,
  createCategoryAction,
  mergeCategoriesAction,
  unarchiveCategoryAction,
  updateAccountAction,
  updateCategoryAction,
} from "./actions"
import {
  ACCOUNT_TYPE_LABELS,
  type AccountDto,
  type AccountTypeValue,
  type CategoryDto,
  type CategoryGroupDto,
  type CategoryKindValue,
} from "./types"

const ACCOUNT_TYPES: AccountTypeValue[] = [
  "CASH",
  "BANK",
  "SAVINGS",
  "CREDIT_CARD",
  "WALLET",
  "INVESTMENT",
  "LOAN",
  "OTHER",
]

interface AccountsClientProps {
  accounts: AccountDto[]
  categories: CategoryDto[]
  groups: CategoryGroupDto[]
  homeCurrency: string
}

export function AccountsClient({
  accounts,
  categories,
  groups,
  homeCurrency,
}: AccountsClientProps) {
  const router = useRouter()
  const [accountOpen, setAccountOpen] = React.useState(false)
  const [editingAccount, setEditingAccount] = React.useState<AccountDto | null>(
    null
  )
  const [accName, setAccName] = React.useState("")
  const [accType, setAccType] = React.useState<AccountTypeValue>("BANK")
  const [accCurrency, setAccCurrency] = React.useState(homeCurrency)
  const [accOpening, setAccOpening] = React.useState<number | null>(0)
  const [accError, setAccError] = React.useState<string | null>(null)
  const [accPending, setAccPending] = React.useState(false)

  const [categoryOpen, setCategoryOpen] = React.useState(false)
  const [editingCategory, setEditingCategory] =
    React.useState<CategoryDto | null>(null)
  const [catName, setCatName] = React.useState("")
  const [catKind, setCatKind] = React.useState<CategoryKindValue>("EXPENSE")
  const [catGroupId, setCatGroupId] = React.useState("")
  const [catError, setCatError] = React.useState<string | null>(null)
  const [catPending, setCatPending] = React.useState(false)

  const [mergeSource, setMergeSource] = React.useState<CategoryDto | null>(null)
  const [mergeTargetId, setMergeTargetId] = React.useState("")
  const [mergeError, setMergeError] = React.useState<string | null>(null)
  const [mergePending, setMergePending] = React.useState(false)

  const [showArchivedCategories, setShowArchivedCategories] =
    React.useState(false)

  const activeAccounts = accounts.filter((a) => !a.archivedAt)
  const netBalance = activeAccounts
    .filter((a) => a.currency === homeCurrency)
    .reduce((sum, a) => sum + a.balance, 0)

  const visibleCategories = categories.filter((c) =>
    showArchivedCategories ? true : !c.archivedAt
  )

  function openNewAccount() {
    setEditingAccount(null)
    setAccName("")
    setAccType("BANK")
    setAccCurrency(homeCurrency)
    setAccOpening(0)
    setAccError(null)
    setAccountOpen(true)
  }

  function openEditAccount(account: AccountDto) {
    setEditingAccount(account)
    setAccName(account.name)
    setAccType(account.type)
    setAccCurrency(account.currency)
    setAccOpening(account.openingBalance)
    setAccError(null)
    setAccountOpen(true)
  }

  async function submitAccount(event: React.FormEvent) {
    event.preventDefault()
    setAccPending(true)
    setAccError(null)
    const result = editingAccount
      ? await updateAccountAction(editingAccount.id, {
          name: accName,
          type: accType,
          currency: accCurrency,
          openingBalance: accOpening ?? 0,
        })
      : await createAccountAction({
          name: accName,
          type: accType,
          currency: accCurrency,
          openingBalance: accOpening ?? 0,
        })
    setAccPending(false)
    if (!result.ok) {
      setAccError(result.message ?? "Could not save account.")
      return
    }
    setAccountOpen(false)
    router.refresh()
  }

  async function handleArchiveAccount(account: AccountDto) {
    const result = await archiveAccountAction(account.id)
    if (result.ok) router.refresh()
  }

  function openNewCategory() {
    setEditingCategory(null)
    setCatName("")
    setCatKind("EXPENSE")
    setCatGroupId(groups[0]?.id ?? "")
    setCatError(null)
    setCategoryOpen(true)
  }

  function openEditCategory(category: CategoryDto) {
    setEditingCategory(category)
    setCatName(category.name)
    setCatKind(category.kind)
    setCatGroupId(category.groupId ?? "")
    setCatError(null)
    setCategoryOpen(true)
  }

  async function submitCategory(event: React.FormEvent) {
    event.preventDefault()
    setCatPending(true)
    setCatError(null)
    const payload = {
      name: catName,
      kind: catKind,
      groupId: catGroupId || null,
    }
    const result = editingCategory
      ? await updateCategoryAction(editingCategory.id, payload)
      : await createCategoryAction(payload)
    setCatPending(false)
    if (!result.ok) {
      setCatError(result.message ?? "Could not save category.")
      return
    }
    setCategoryOpen(false)
    router.refresh()
  }

  function openMerge(category: CategoryDto) {
    setMergeSource(category)
    const firstTarget = categories.find(
      (c) => c.id !== category.id && c.kind === category.kind && !c.archivedAt
    )
    setMergeTargetId(firstTarget?.id ?? "")
    setMergeError(null)
  }

  async function submitMerge(event: React.FormEvent) {
    event.preventDefault()
    if (!mergeSource || !mergeTargetId) return
    setMergePending(true)
    setMergeError(null)
    const result = await mergeCategoriesAction(mergeSource.id, mergeTargetId)
    setMergePending(false)
    if (!result.ok) {
      setMergeError(result.message ?? "Could not merge categories.")
      return
    }
    setMergeSource(null)
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-baseline justify-between gap-4 border border-border bg-card p-5">
        <div>
          <p className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
            Total ({homeCurrency} accounts)
          </p>
          <p className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">
            <Money amountMinor={netBalance} currency={homeCurrency} />
          </p>
        </div>
        <p className="text-xs text-muted-foreground">
          {activeAccounts.length} active{" "}
          {activeAccounts.length === 1 ? "account" : "accounts"} · Balances are
          derived from posted transactions
        </p>
      </div>

      <Tabs defaultValue="accounts" className="w-full">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="accounts">Accounts</TabsTrigger>
            <TabsTrigger value="categories">Categories</TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-2">
            <Button onClick={openNewAccount} size="sm">
              <RiAddLine aria-hidden="true" className="size-4" />
              New account
            </Button>
            <Button onClick={openNewCategory} variant="outline" size="sm">
              <RiAddLine aria-hidden="true" className="size-4" />
              New category
            </Button>
          </div>
        </div>

        <TabsContent value="accounts" className="mt-4">
          {activeAccounts.length === 0 ? (
            <div className="border border-dashed border-border p-8 text-center">
              <p className="font-medium">No accounts yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Add a cash, bank, card or savings account to start recording
                money.
              </p>
              <Button className="mt-4" onClick={openNewAccount} size="sm">
                Add your first account
              </Button>
            </div>
          ) : (
            <div className="divide-y divide-border border border-border bg-card">
              {activeAccounts.map((account) => (
                <div
                  key={account.id}
                  className="flex flex-wrap items-center justify-between gap-3 p-4"
                >
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/accounts/${account.id}`}
                      className="inline-flex items-center gap-1.5 font-medium hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span>{account.name}</span>
                      <RiArrowRightLine
                        aria-hidden="true"
                        className="size-3.5 text-muted-foreground"
                      />
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {ACCOUNT_TYPE_LABELS[account.type]} · {account.currency}
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <p
                      className={`text-base font-semibold tabular-nums ${
                        account.balance < 0 ? "text-destructive" : ""
                      }`}
                    >
                      <Money
                        amountMinor={account.balance}
                        currency={account.currency}
                      />
                    </p>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Edit ${account.name}`}
                      onClick={() => openEditAccount(account)}
                    >
                      <RiEditLine className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Archive ${account.name}`}
                      onClick={() => handleArchiveAccount(account)}
                    >
                      <RiArchiveLine className="size-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="categories" className="mt-4">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              {visibleCategories.length}{" "}
              {visibleCategories.length === 1 ? "category" : "categories"}
            </p>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowArchivedCategories((prev) => !prev)}
            >
              {showArchivedCategories ? "Hide archived" : "Show archived"}
            </Button>
          </div>
          <div className="divide-y divide-border border border-border bg-card">
            {visibleCategories.map((category) => (
              <div
                key={category.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <p
                    className={`font-medium ${
                      category.archivedAt
                        ? "text-muted-foreground line-through"
                        : ""
                    }`}
                  >
                    {category.name}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {category.kind === "INCOME" ? "Income" : "Expense"}
                    {category.groupName ? ` · ${category.groupName}` : ""}
                    {category.archivedAt ? " · Archived" : ""}
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`Edit ${category.name}`}
                    onClick={() => openEditCategory(category)}
                  >
                    <RiEditLine className="size-4" />
                  </Button>
                  {!category.archivedAt ? (
                    <>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Merge ${category.name}`}
                        onClick={() => openMerge(category)}
                      >
                        <RiGitMergeLine className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Archive ${category.name}`}
                        onClick={async () => {
                          const res = await archiveCategoryAction(category.id)
                          if (res.ok) router.refresh()
                        }}
                      >
                        <RiArchiveLine className="size-4" />
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Restore ${category.name}`}
                      onClick={async () => {
                        const res = await unarchiveCategoryAction(category.id)
                        if (res.ok) router.refresh()
                      }}
                    >
                      <RiInboxUnarchiveLine className="size-4" />
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <ResponsiveDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        title={editingAccount ? "Edit account" : "New account"}
        description="Balances are calculated from opening balance plus posted transactions."
      >
        <form onSubmit={submitAccount} className="flex flex-col gap-4">
          {accError ? (
            <p role="alert" className="text-sm text-destructive">
              {accError}
            </p>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-name">Name</Label>
            <Input
              id="account-name"
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="e.g. HDFC Checking"
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-type">Type</Label>
              <select
                id="account-type"
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountTypeValue)}
                className="h-9 border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {ACCOUNT_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {ACCOUNT_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="account-currency">Currency</Label>
              <Input
                id="account-currency"
                value={accCurrency}
                onChange={(e) => setAccCurrency(e.target.value.toUpperCase())}
                maxLength={3}
                required
              />
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="account-opening">Opening balance</Label>
            <AmountInput
              id="account-opening"
              value={accOpening}
              onValueChange={setAccOpening}
              currency={accCurrency.length === 3 ? accCurrency : homeCurrency}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAccountOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={accPending}>
              {accPending ? "Saving..." : "Save account"}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={categoryOpen}
        onOpenChange={setCategoryOpen}
        title={editingCategory ? "Edit category" : "New category"}
        description="Organize expenses and income in your workspace."
      >
        <form onSubmit={submitCategory} className="flex flex-col gap-4">
          {catError ? (
            <p role="alert" className="text-sm text-destructive">
              {catError}
            </p>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="category-name">Name</Label>
            <Input
              id="category-name"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Groceries"
              required
            />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="category-kind">Kind</Label>
              <select
                id="category-kind"
                value={catKind}
                onChange={(e) =>
                  setCatKind(e.target.value as CategoryKindValue)
                }
                className="h-9 border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="EXPENSE">Expense</option>
                <option value="INCOME">Income</option>
              </select>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="category-group">Group</Label>
              <select
                id="category-group"
                value={catGroupId}
                onChange={(e) => setCatGroupId(e.target.value)}
                className="h-9 border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="">No group</option>
                {groups.map((group) => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setCategoryOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={catPending}>
              {catPending ? "Saving..." : "Save category"}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>

      <ResponsiveDialog
        open={mergeSource !== null}
        onOpenChange={(open) => {
          if (!open) setMergeSource(null)
        }}
        title={mergeSource ? `Merge "${mergeSource.name}"` : "Merge category"}
        description="Moves every transaction split to the target category and archives the source."
      >
        <form onSubmit={submitMerge} className="flex flex-col gap-4">
          {mergeError ? (
            <p role="alert" className="text-sm text-destructive">
              {mergeError}
            </p>
          ) : null}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="merge-target">Move all splits into</Label>
            <select
              id="merge-target"
              value={mergeTargetId}
              onChange={(e) => setMergeTargetId(e.target.value)}
              className="h-9 border border-input bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              required
            >
              {categories
                .filter(
                  (c) =>
                    mergeSource &&
                    c.id !== mergeSource.id &&
                    c.kind === mergeSource.kind &&
                    !c.archivedAt
                )
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setMergeSource(null)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mergePending || !mergeTargetId}>
              {mergePending ? "Merging..." : "Merge categories"}
            </Button>
          </div>
        </form>
      </ResponsiveDialog>
    </div>
  )
}
