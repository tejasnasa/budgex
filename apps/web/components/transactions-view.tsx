"use client"

import * as React from "react"
import { RiSearchLine } from "@remixicon/react"

import { CategoryIcon } from "@/components/category-icon"
import { EmptyState } from "@/components/data-states"
import { Money } from "@/components/money"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  ACCOUNTS,
  CATEGORIES,
  SAMPLE_CURRENCY,
  accountName,
  formatShortDate,
  groupTransactionsByDate,
  type SampleTransaction,
} from "@/lib/sample-data"

const ALL = "all"

function TransactionsView({
  transactions,
}: {
  transactions: SampleTransaction[]
}) {
  const [query, setQuery] = React.useState("")
  const [category, setCategory] = React.useState(ALL)
  const [account, setAccount] = React.useState(ALL)

  const visible = transactions.filter((transaction) => {
    const merchant = transaction.merchant.toLowerCase()
    const matchesQuery =
      query.trim() === "" || merchant.includes(query.trim().toLowerCase())
    const matchesCategory =
      category === ALL || transaction.category === category
    const matchesAccount = account === ALL || transaction.accountId === account
    return matchesQuery && matchesCategory && matchesAccount
  })

  const groups = groupTransactionsByDate(visible)
  const totalMinor = visible.reduce(
    (sum, transaction) => sum + transaction.amountMinor,
    0
  )

  function clearFilters() {
    setQuery("")
    setCategory(ALL)
    setAccount(ALL)
  }

  return (
    <div className="flex flex-col gap-5">
      <Card className="border-t-2 border-t-foreground">
        <CardContent className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-muted-foreground uppercase">
              Filter register
            </span>
            <span className="font-mono text-[0.6rem] tracking-[0.14em] text-muted-foreground uppercase">
              December 2026
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="transaction-search">Search</Label>
              <div className="relative">
                <RiSearchLine
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="transaction-search"
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Search by payee"
                  className="pl-8"
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="transaction-category">Category</Label>
              <Select
                value={category}
                onValueChange={(value) => {
                  if (typeof value === "string") setCategory(value)
                }}
              >
                <SelectTrigger id="transaction-category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All categories</SelectItem>
                  {Object.values(CATEGORIES).map((item) => (
                    <SelectItem key={item.key} value={item.key}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="transaction-account">Account</Label>
              <Select
                value={account}
                onValueChange={(value) => {
                  if (typeof value === "string") setAccount(value)
                }}
              >
                <SelectTrigger id="transaction-account" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All accounts</SelectItem>
                  {ACCOUNTS.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>
          {visible.length} transaction{visible.length === 1 ? "" : "s"} · net{" "}
          <Money
            amountMinor={totalMinor}
            currency={SAMPLE_CURRENCY}
            className="font-medium text-foreground"
          />
        </span>
      </div>

      {groups.length === 0 ? (
        <Card className="border-t-2 border-t-foreground">
          <CardContent>
            <EmptyState
              stamp="No match"
              stampTone="muted"
              title="No transactions match"
              description="Try a different payee, category or account."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Clear filters
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        groups.map((group) => (
          <section key={group.date} aria-label={formatShortDate(group.date)}>
            <h2 className="mb-2 flex items-center gap-3 font-mono text-[0.62rem] font-medium tracking-[0.2em] text-muted-foreground uppercase">
              <span>{formatShortDate(group.date)}</span>
              <span aria-hidden="true" className="h-px flex-1 bg-border" />
            </h2>
            <Card className="border-t-2 border-t-foreground">
              <CardContent>
                <ul className="flex flex-col md:hidden">
                  {group.items.map((transaction) => (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                    />
                  ))}
                </ul>

                <div className="hidden md:block">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Payee</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Account</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {group.items.map((transaction) => {
                        const category = CATEGORIES[transaction.category]
                        return (
                          <TableRow key={transaction.id}>
                            <TableCell className="font-medium">
                              {transaction.merchant}
                            </TableCell>
                            <TableCell>
                              <span className="flex items-center gap-2">
                                <CategoryIcon
                                  icon={category.icon}
                                  color={category.color}
                                  size="sm"
                                />
                                {category.name}
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {accountName(transaction.accountId)}
                            </TableCell>
                            <TableCell className="text-right">
                              <TransactionAmount transaction={transaction} />
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </section>
        ))
      )}
    </div>
  )
}

function TransactionAmount({
  transaction,
}: {
  transaction: SampleTransaction
}) {
  const income = transaction.amountMinor > 0
  return (
    <Money
      amountMinor={transaction.amountMinor}
      currency={SAMPLE_CURRENCY}
      signDisplay={income ? "always" : "auto"}
      className={income ? "font-medium text-positive" : "font-medium"}
    />
  )
}

function TransactionRow({ transaction }: { transaction: SampleTransaction }) {
  const category = CATEGORIES[transaction.category]
  return (
    <li className="flex items-center justify-between gap-3 border-b border-border py-3 first:pt-0 last:border-0 last:pb-0">
      <div className="flex min-w-0 items-center gap-3">
        <CategoryIcon
          icon={category.icon}
          color={category.color}
          label={category.name}
        />
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">
            {transaction.merchant}
          </div>
          <div className="truncate text-xs text-muted-foreground">
            {category.name} · {accountName(transaction.accountId)}
          </div>
        </div>
      </div>
      <div className="shrink-0 text-sm">
        <TransactionAmount transaction={transaction} />
      </div>
    </li>
  )
}

export { TransactionsView }
