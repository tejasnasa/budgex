import Link from "next/link"
import {
  RiArrowDownLine,
  RiArrowRightSLine,
  RiArrowUpLine,
  RiWallet3Line,
} from "@remixicon/react"

import { CategoryIcon } from "@/components/category-icon"
import { Money } from "@/components/money"
import { PageHeader } from "@/components/page-header"
import { ProgressBar, type ProgressTone } from "@/components/progress-bar"
import { StatCard } from "@/components/stat-card"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  ACCOUNTS,
  BUDGETS,
  CATEGORIES,
  PLANNED_RESERVE_MINOR,
  SAMPLE_CURRENCY,
  TRANSACTIONS,
  accountName,
  formatShortDate,
  incomeTotalMinor,
  spentByCategoryMinor,
  spendingTotalMinor,
  totalBalanceMinor,
} from "@/lib/sample-data"

function budgetTone(percent: number): ProgressTone {
  if (percent > 100) return "negative"
  if (percent >= 80) return "warning"
  return "positive"
}

export default function DashboardPage() {
  const income = incomeTotalMinor(TRANSACTIONS)
  const spending = spendingTotalMinor(TRANSACTIONS)
  const safeToSpend = income - spending - PLANNED_RESERVE_MINOR
  const netSaved = income - spending
  const balance = totalBalanceMinor(ACCOUNTS)

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Monday, 28 December · all amounts in INR"
        actions={
          <Button variant="outline" render={<Link href="/transactions" />}>
            View transactions
          </Button>
        }
      />

      <section
        aria-label="Monthly summary"
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
      >
        <Card className="gap-3 md:col-span-2">
          <CardHeader>
            <CardDescription className="text-xs font-medium tracking-wide uppercase">
              Safe to spend
            </CardDescription>
            <CardTitle className="font-mono text-4xl font-medium tracking-tight tabular-nums sm:text-5xl">
              <Money amountMinor={safeToSpend} currency={SAMPLE_CURRENCY} />
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">
            Income minus spending and money kept back for upcoming bills.
          </CardContent>
        </Card>

        <StatCard
          title="Income this month"
          value={<Money amountMinor={income} currency={SAMPLE_CURRENCY} />}
          hint="2 payments received"
          icon={<RiArrowDownLine />}
        />
        <StatCard
          title="Spent this month"
          value={<Money amountMinor={spending} currency={SAMPLE_CURRENCY} />}
          hint="7 expenses across 6 categories"
          icon={<RiArrowUpLine />}
        />
        <StatCard
          title="Net saved"
          value={<Money amountMinor={netSaved} currency={SAMPLE_CURRENCY} />}
          hint="Income left after spending"
          icon={<RiWallet3Line />}
        />
        <StatCard
          title="Across accounts"
          value={<Money amountMinor={balance} currency={SAMPLE_CURRENCY} />}
          hint="3 accounts including one card"
          icon={<RiWallet3Line />}
          className="md:col-span-1 lg:col-span-3"
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Budget pace</CardTitle>
            <CardDescription>
              Where each category stands against its monthly limit.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {BUDGETS.slice(0, 5).map((budget) => {
              const category = CATEGORIES[budget.category]
              const spent = spentByCategoryMinor(TRANSACTIONS, budget.category)
              const percent = (spent / budget.limitMinor) * 100
              return (
                <div key={budget.category} className="flex items-start gap-3">
                  <CategoryIcon
                    icon={category.icon}
                    color={category.color}
                    label={category.name}
                    size="sm"
                  />
                  <ProgressBar
                    className="min-w-0 flex-1"
                    label={category.name}
                    value={percent}
                    tone={budgetTone(percent)}
                    valueText={
                      <span className="flex items-center gap-1">
                        <Money amountMinor={spent} currency={SAMPLE_CURRENCY} />
                        <span className="text-muted-foreground">
                          / {Math.round(percent)}%
                        </span>
                      </span>
                    }
                  />
                </div>
              )
            })}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Accounts</CardTitle>
            <CardDescription>Balances as of today.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {ACCOUNTS.map((account) => (
              <div
                key={account.id}
                className="flex items-center justify-between gap-3 border-b pb-3 last:border-0 last:pb-0"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CategoryIcon
                    icon={account.icon}
                    color={account.color}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">
                      {account.name}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {account.kind}
                    </div>
                  </div>
                </div>
                <Money
                  amountMinor={account.balanceMinor}
                  currency={SAMPLE_CURRENCY}
                  className="shrink-0 text-sm font-medium"
                />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div className="flex flex-col gap-1">
            <CardTitle>Recent activity</CardTitle>
            <CardDescription>The last five transactions.</CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            render={<Link href="/transactions" />}
          >
            See all
            <RiArrowRightSLine aria-hidden="true" />
          </Button>
        </CardHeader>
        <CardContent className="flex flex-col">
          {TRANSACTIONS.slice(0, 5).map((transaction) => {
            const category = CATEGORIES[transaction.category]
            const income = transaction.amountMinor > 0
            return (
              <div
                key={transaction.id}
                className="flex items-center justify-between gap-3 border-b py-3 first:pt-0 last:border-0 last:pb-0"
              >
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
                      {category.name} · {accountName(transaction.accountId)} ·{" "}
                      {formatShortDate(transaction.date)}
                    </div>
                  </div>
                </div>
                <Money
                  amountMinor={transaction.amountMinor}
                  currency={SAMPLE_CURRENCY}
                  signDisplay={income ? "always" : "auto"}
                  className={
                    income
                      ? "shrink-0 text-sm font-medium text-positive"
                      : "shrink-0 text-sm font-medium"
                  }
                />
              </div>
            )
          })}
        </CardContent>
      </Card>
    </>
  )
}
