"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  RiAddLine,
  RiBookmarkLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiEditLine,
  RiFileCopyLine,
  RiSearchLine,
} from "@remixicon/react"

import { Money } from "@/components/money"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  bulkUpdateTransactionsAction,
  createSavedViewAction,
  deleteSavedViewAction,
  deleteTransactionAction,
  duplicateTransactionAction,
  restoreTransactionAction,
} from "./actions"
import { TransactionFormDialog } from "./transaction-form"
import type {
  AccountDto,
  CategoryDto,
  PayeeDto,
  SavedViewDto,
  TagDto,
  TransactionDto,
} from "./types"

interface TransactionsClientProps {
  initialItems: TransactionDto[]
  initialNextCursor: string | null
  initialHasMore: boolean
  accounts: AccountDto[]
  categories: CategoryDto[]
  payees: PayeeDto[]
  tags: TagDto[]
  savedViews: SavedViewDto[]
  homeCurrency: string
  today: string
  initialFilters: {
    search: string
    accountId: string
    categoryId: string
    tagId: string
    type: string
    dateFrom: string
    dateTo: string
  }
}

export function TransactionsClient({
  initialItems,
  initialNextCursor,
  initialHasMore,
  accounts,
  categories,
  payees,
  tags,
  savedViews,
  homeCurrency,
  today,
  initialFilters,
}: TransactionsClientProps) {
  const router = useRouter()
  const pathname = usePathname()

  const [extraState, setExtraState] = React.useState<{
    baseKey: TransactionDto[]
    items: TransactionDto[]
    nextCursor: string | null
    hasMore: boolean
  }>({
    baseKey: initialItems,
    items: [],
    nextCursor: initialNextCursor,
    hasMore: initialHasMore,
  })
  const [loadingMore, setLoadingMore] = React.useState(false)

  const extraActive = extraState.baseKey === initialItems
  const items = React.useMemo(
    () => (extraActive ? [...initialItems, ...extraState.items] : initialItems),
    [extraActive, initialItems, extraState.items]
  )
  const nextCursor = extraActive ? extraState.nextCursor : initialNextCursor
  const hasMore = extraActive ? extraState.hasMore : initialHasMore

  const [search, setSearch] = React.useState(initialFilters.search)
  const [accountId, setAccountId] = React.useState(initialFilters.accountId)
  const [categoryId, setCategoryId] = React.useState(initialFilters.categoryId)
  const [tagId, setTagId] = React.useState(initialFilters.tagId)
  const [type, setType] = React.useState(initialFilters.type)
  const [dateFrom, setDateFrom] = React.useState(initialFilters.dateFrom)
  const [dateTo, setDateTo] = React.useState(initialFilters.dateTo)

  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set())
  const [bulkCategoryId, setBulkCategoryId] = React.useState("")
  const [bulkPending, setBulkPending] = React.useState(false)

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<TransactionDto | null>(null)
  const [undoItem, setUndoItem] = React.useState<{
    id: string
    label: string
  } | null>(null)

  const [savingView, setSavingView] = React.useState(false)
  const [viewName, setViewName] = React.useState("")

  const activeFilters = React.useMemo(() => {
    const out: Record<string, string> = {}
    if (search.trim()) out.search = search.trim()
    if (accountId) out.accountId = accountId
    if (categoryId) out.categoryId = categoryId
    if (tagId) out.tagId = tagId
    if (type) out.type = type
    if (dateFrom) out.dateFrom = dateFrom
    if (dateTo) out.dateTo = dateTo
    return out
  }, [search, accountId, categoryId, tagId, type, dateFrom, dateTo])

  const hasFilters = Object.keys(activeFilters).length > 0

  function pushFilters(next: Record<string, string>) {
    const params = new URLSearchParams(next)
    const query = params.toString()
    router.push(query ? `${pathname}?${query}` : pathname)
  }

  function applyCurrentFilters(event?: React.FormEvent) {
    event?.preventDefault()
    pushFilters(activeFilters)
  }

  function clearFilters() {
    setSearch("")
    setAccountId("")
    setCategoryId("")
    setTagId("")
    setType("")
    setDateFrom("")
    setDateTo("")
    router.push(pathname)
  }

  async function loadMore() {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    const params = new URLSearchParams(activeFilters)
    params.set("cursor", nextCursor)
    params.set("limit", "50")
    try {
      const response = await fetch(`/api/v1/transactions?${params.toString()}`)
      if (response.ok) {
        const data = (await response.json()) as {
          transactions: Array<{
            id: string
            accountId: string
            account: { name: string }
            type: TransactionDto["type"]
            amount: number
            currency: string
            homeAmount: number
            date: string
            payeeId: string | null
            payee: { name: string } | null
            note: string | null
            status: TransactionDto["status"]
            transferId: string | null
            splits: Array<{
              id: string
              categoryId: string
              category: {
                name: string
                icon: string | null
                color: string | null
              }
              amount: number
            }>
            tags: Array<{ tag: { id: string; name: string } }>
          }>
          nextCursor: string | null
          hasMore: boolean
        }
        const mapped: TransactionDto[] = data.transactions.map((row) => ({
          id: row.id,
          accountId: row.accountId,
          accountName: row.account.name,
          type: row.type,
          amount: row.amount,
          currency: row.currency,
          homeAmount: row.homeAmount,
          date: row.date.slice(0, 10),
          payeeId: row.payeeId,
          payeeName: row.payee?.name ?? null,
          note: row.note,
          status: row.status,
          transferId: row.transferId,
          splits: row.splits.map((s) => ({
            id: s.id,
            categoryId: s.categoryId,
            categoryName: s.category.name,
            categoryIcon: s.category.icon,
            categoryColor: s.category.color,
            amount: s.amount,
          })),
          tags: row.tags.map((t) => t.tag),
        }))
        setExtraState((prev) => ({
          baseKey: initialItems,
          items:
            prev.baseKey === initialItems ? [...prev.items, ...mapped] : mapped,
          nextCursor: data.nextCursor,
          hasMore: data.hasMore,
        }))
      }
    } finally {
      setLoadingMore(false)
    }
  }

  async function handleDelete(tx: TransactionDto) {
    const res = await deleteTransactionAction(tx.id)
    if (res.ok) {
      setUndoItem({
        id: tx.id,
        label: tx.payeeName ?? tx.note ?? tx.type,
      })
      router.refresh()
    }
  }

  async function handleUndo() {
    if (!undoItem) return
    const res = await restoreTransactionAction(undoItem.id)
    if (res.ok) {
      setUndoItem(null)
      router.refresh()
    }
  }

  async function handleDuplicate(tx: TransactionDto) {
    const res = await duplicateTransactionAction(tx.id, today)
    if (res.ok) router.refresh()
  }

  async function handleBulkDelete() {
    if (selectedIds.size === 0) return
    setBulkPending(true)
    const res = await bulkUpdateTransactionsAction({
      ids: Array.from(selectedIds),
      delete: true,
    })
    setBulkPending(false)
    if (res.ok) {
      setSelectedIds(new Set())
      router.refresh()
    }
  }

  async function handleBulkCategorize() {
    if (selectedIds.size === 0 || !bulkCategoryId) return
    setBulkPending(true)
    const res = await bulkUpdateTransactionsAction({
      ids: Array.from(selectedIds),
      categoryId: bulkCategoryId,
    })
    setBulkPending(false)
    if (res.ok) {
      setSelectedIds(new Set())
      setBulkCategoryId("")
      router.refresh()
    }
  }

  async function handleSaveView(event: React.FormEvent) {
    event.preventDefault()
    if (!viewName.trim()) return
    const res = await createSavedViewAction({
      name: viewName.trim(),
      filters: activeFilters,
    })
    if (res.ok) {
      setViewName("")
      setSavingView(false)
      router.refresh()
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const netTotal = items.reduce((sum, tx) => {
    if (tx.type === "TRANSFER" || tx.type === "ADJUSTMENT") return sum
    return sum + (tx.type === "EXPENSE" ? -tx.homeAmount : tx.homeAmount)
  }, 0)

  const grouped = React.useMemo(() => {
    const map = new Map<string, TransactionDto[]>()
    for (const item of items) {
      const list = map.get(item.date) ?? []
      list.push(item)
      map.set(item.date, list)
    }
    return Array.from(map.entries())
  }, [items])

  return (
    <div className="flex flex-col gap-5">
      {undoItem ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 border border-border bg-card px-4 py-2.5 text-sm"
        >
          <span>Deleted &ldquo;{undoItem.label}&rdquo;.</span>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={handleUndo}>
              Undo
            </Button>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Dismiss undo banner"
              onClick={() => setUndoItem(null)}
            >
              <RiCloseLine className="size-4" />
            </Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground tabular-nums">
          {items.length} {items.length === 1 ? "transaction" : "transactions"} ·
          net{" "}
          <span className="font-mono text-foreground">
            <Money
              amountMinor={netTotal}
              currency={homeCurrency}
              signDisplay="exceptZero"
            />
          </span>
        </p>
        <Button
          size="sm"
          onClick={() => {
            setEditing(null)
            setFormOpen(true)
          }}
        >
          <RiAddLine aria-hidden="true" className="size-4" />
          Add transaction
        </Button>
      </div>

      <form
        method="get"
        action="/transactions"
        onSubmit={applyCurrentFilters}
        className="flex flex-col gap-3 border border-border bg-card p-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1 sm:col-span-2 lg:col-span-1">
            <Label htmlFor="filter-search">Search</Label>
            <div className="relative">
              <RiSearchLine
                aria-hidden="true"
                className="pointer-events-none absolute top-2.5 left-2.5 size-4 text-muted-foreground"
              />
              <Input
                id="filter-search"
                name="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Payee, note, tag..."
                className="pl-8"
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="filter-account">Account</Label>
            <select
              id="filter-account"
              name="accountId"
              value={accountId}
              onChange={(e) => {
                setAccountId(e.target.value)
                pushFilters({
                  ...activeFilters,
                  accountId: e.target.value,
                })
              }}
              className="h-9 border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All accounts</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="filter-category">Category</Label>
            <select
              id="filter-category"
              name="categoryId"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value)
                pushFilters({
                  ...activeFilters,
                  categoryId: e.target.value,
                })
              }}
              className="h-9 border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All categories</option>
              {categories
                .filter((c) => !c.archivedAt)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <Label htmlFor="filter-type">Type</Label>
            <select
              id="filter-type"
              name="type"
              value={type}
              onChange={(e) => {
                setType(e.target.value)
                pushFilters({
                  ...activeFilters,
                  type: e.target.value,
                })
              }}
              className="h-9 border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="">All types</option>
              <option value="EXPENSE">Expense</option>
              <option value="INCOME">Income</option>
              <option value="TRANSFER">Transfer</option>
              <option value="ADJUSTMENT">Adjustment</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="filter-from" className="text-xs">
                From
              </Label>
              <Input
                id="filter-from"
                name="dateFrom"
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="h-8 w-36"
              />
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="filter-to" className="text-xs">
                To
              </Label>
              <Input
                id="filter-to"
                name="dateTo"
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="h-8 w-36"
              />
            </div>
            {tags.length > 0 ? (
              <div className="flex flex-col gap-1">
                <Label htmlFor="filter-tag" className="text-xs">
                  Tag
                </Label>
                <select
                  id="filter-tag"
                  name="tagId"
                  value={tagId}
                  onChange={(e) => setTagId(e.target.value)}
                  className="h-8 border border-input bg-background px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <option value="">Any tag</option>
                  {tags.map((tag) => (
                    <option key={tag.id} value={tag.id}>
                      #{tag.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" variant="secondary">
              Apply
            </Button>
            {hasFilters ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setSavingView((prev) => !prev)}
                >
                  <RiBookmarkLine className="size-3.5" />
                  Save view
                </Button>
              </>
            ) : null}
          </div>
        </div>

        {savingView ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <Input
              aria-label="Saved view name"
              value={viewName}
              onChange={(e) => setViewName(e.target.value)}
              placeholder="View name, e.g. Work lunches"
              className="h-8 max-w-xs"
            />
            <Button size="sm" type="button" onClick={handleSaveView}>
              Save
            </Button>
          </div>
        ) : null}

        {savedViews.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            <span className="text-xs text-muted-foreground">Saved views:</span>
            {savedViews.map((view) => (
              <div
                key={view.id}
                className="inline-flex items-center border border-border bg-muted/40 text-xs"
              >
                <button
                  type="button"
                  onClick={() => pushFilters(view.filters)}
                  className="px-2 py-1 hover:bg-muted"
                >
                  {view.name}
                </button>
                <button
                  type="button"
                  aria-label={`Delete view ${view.name}`}
                  onClick={async () => {
                    const res = await deleteSavedViewAction(view.id)
                    if (res.ok) router.refresh()
                  }}
                  className="border-l border-border px-1.5 py-1 text-muted-foreground hover:text-destructive"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        ) : null}
      </form>

      {selectedIds.size > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border border-border bg-muted/50 px-4 py-2.5 text-sm">
          <span>{selectedIds.size} selected</span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Bulk set category"
              value={bulkCategoryId}
              onChange={(e) => setBulkCategoryId(e.target.value)}
              className="h-8 border border-input bg-background px-2 text-xs outline-none"
            >
              <option value="">Set category...</option>
              {categories
                .filter((c) => !c.archivedAt)
                .map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
            </select>
            <Button
              size="sm"
              variant="secondary"
              disabled={!bulkCategoryId || bulkPending}
              onClick={handleBulkCategorize}
            >
              Apply
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={bulkPending}
              onClick={handleBulkDelete}
            >
              Delete selected
            </Button>
          </div>
        </div>
      ) : null}

      {items.length === 0 ? (
        <div className="border border-dashed border-border p-10 text-center">
          <p className="font-medium">
            {hasFilters ? "No transactions match" : "No transactions yet"}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {hasFilters
              ? "Try widening your date range or clearing the active filters."
              : "Record your first expense, income or transfer to start tracking."}
          </p>
          {hasFilters ? (
            <Button
              className="mt-4"
              size="sm"
              variant="outline"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          ) : (
            <Button
              className="mt-4"
              size="sm"
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              Add transaction
            </Button>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {grouped.map(([day, rows]) => (
            <section key={day} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="font-mono text-xs font-medium tracking-wider text-muted-foreground uppercase">
                  {day}
                </h2>
                <span className="font-mono text-xs text-muted-foreground tabular-nums">
                  {rows.length} {rows.length === 1 ? "entry" : "entries"}
                </span>
              </div>
              <ul className="divide-y divide-border border border-border bg-card">
                {rows.map((tx) => {
                  const signed = tx.type === "EXPENSE" ? -tx.amount : tx.amount
                  const title =
                    tx.payeeName ??
                    tx.note ??
                    (tx.type === "TRANSFER"
                      ? "Transfer"
                      : tx.type === "ADJUSTMENT"
                        ? "Reconciliation"
                        : tx.type)
                  return (
                    <li
                      key={tx.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <input
                          type="checkbox"
                          aria-label={`Select ${title}`}
                          checked={selectedIds.has(tx.id)}
                          onChange={() => toggleSelect(tx.id)}
                          className="mt-1 size-4 shrink-0 accent-primary"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{title}</p>
                          <p className="truncate text-xs text-muted-foreground">
                            {tx.accountName}
                            {tx.splits.length > 0
                              ? ` · ${tx.splits.map((s) => s.categoryName).join(", ")}`
                              : tx.type === "TRANSFER"
                                ? " · Transfer"
                                : tx.type === "ADJUSTMENT"
                                  ? " · Adjustment"
                                  : ""}
                            {tx.tags.length > 0
                              ? ` · ${tx.tags.map((t) => `#${t.name}`).join(" ")}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`font-mono text-sm font-medium tabular-nums ${
                            tx.type === "INCOME" ? "text-positive" : ""
                          }`}
                        >
                          <Money
                            amountMinor={signed}
                            currency={tx.currency}
                            signDisplay="exceptZero"
                          />
                        </span>
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Edit ${title}`}
                          onClick={() => {
                            setEditing(tx)
                            setFormOpen(true)
                          }}
                        >
                          <RiEditLine className="size-4" />
                        </Button>
                        {tx.type !== "TRANSFER" ? (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Duplicate ${title}`}
                            onClick={() => handleDuplicate(tx)}
                          >
                            <RiFileCopyLine className="size-4" />
                          </Button>
                        ) : null}
                        <Button
                          size="icon-sm"
                          variant="ghost"
                          aria-label={`Delete ${title}`}
                          onClick={() => handleDelete(tx)}
                        >
                          <RiDeleteBinLine className="size-4" />
                        </Button>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}

          {hasMore ? (
            <div className="flex justify-center">
              <Button
                variant="outline"
                size="sm"
                onClick={loadMore}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading..." : "Load more"}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      <TransactionFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        accounts={accounts}
        categories={categories}
        payees={payees}
        today={today}
        editing={editing}
        onSaved={() => router.refresh()}
      />
    </div>
  )
}
