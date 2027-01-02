import Link from "next/link"
import { redirect } from "next/navigation"
import {
  RiArrowDownLine,
  RiArrowRightSLine,
  RiArrowUpLine,
  RiWallet3Line,
} from "@remixicon/react"

import { Money } from "@/components/money"
import { PageHeader } from "@/components/page-header"
import { ProgressBar, type ProgressTone } from "@/components/progress-bar"
import { Stamp } from "@/components/stamp"
import { StatCard } from "@/components/stat-card"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { safeBigIntToNumber } from "@/features/ledger/types"
import { requireActiveContext } from "@/server/page-auth"
import { getDashboardSummary } from "@/server/services/budgets"

function budgetTone(status: "under" | "warning" | "over"): ProgressTone {
  if (status === "over") return "negative"
  if (status === "warning") return "warning"
  return "positive"
}

export default async function DashboardPage() {
  const active = await requireActiveContext()
  if (!active.workspace.onboardingCompletedAt) {
    redirect("/onboarding")
  }
  const summary = await getDashboardSummary(active.ctx)
  const currency = summary.homeCurrency
  const income = safeBigIntToNumber(summary.income)
  const spending = safeBigIntToNumber(summary.spending)
  const netSaved = safeBigIntToNumber(summary.netSaved)
  const totalBalance = safeBigIntToNumber(summary.totalBalance)
  const safeTotal = safeBigIntToNumber(summary.safeToSpend.totalAvailable)
  const safePerDay = safeBigIntToNumber(summary.safeToSpend.perDay)
  const spendingBalance = safeBigIntToNumber(
    summary.safeToSpend.spendingAccountsBalance
  )
  const budgetRemaining = safeBigIntToNumber(
    summary.safeToSpend.budgetRemaining
  )
  const reservedBillsAndGoals = safeBigIntToNumber(
    summary.safeToSpend.reservedBillsAndGoals
  )
  const topCategoryTotal = summary.topCategories.reduce(
    (sum, cat) => sum + safeBigIntToNumber(cat.spent),
    0
  )

  return (
    <>
      <PageHeader
        eyebrow={`Budget period · ${summary.period.start} to ${summary.period.end}`}
        title="Dashboard"
        description={`All amounts in ${currency} · ${summary.period.remainingDays} days left in this period`}
        actions={
          <Button
            variant="outline"
            render={<Link prefetch={false} href="/transactions" />}
          >
            View transactions
          </Button>
        }
      />

      <section
        aria-label="Monthly summary"
        className="grid gap-4 md:grid-cols-2 lg:grid-cols-4"
      >
        <Card className="relative gap-0 overflow-hidden border-t-2 border-t-foreground md:col-span-2 lg:row-span-2">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-5 w-px bg-accent-text/35"
          />
          <CardHeader className="flex flex-row items-center justify-between gap-3 border-b-0 pr-5 pb-0 pl-10">
            <CardDescription className="font-mono text-[0.65rem] font-medium tracking-[0.2em] uppercase">
              Safe to spend
            </CardDescription>
            <Stamp
              tone={safeTotal > 0 ? "positive" : "negative"}
              rotate="right"
            >
              {safeTotal > 0 ? "On track" : "Tight"}
            </Stamp>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col gap-4 pt-4 pr-5 pl-10">
            <div className="inline-block max-w-full">
              <div className="font-mono text-[2.35rem] leading-none font-medium tracking-[-0.04em] whitespace-nowrap tabular-nums sm:text-6xl">
                <Money amountMinor={safeTotal} currency={currency} />
              </div>
              <div aria-hidden="true" className="mt-3 flex flex-col gap-[3px]">
                <div className="h-[3px] w-full bg-foreground" />
                <div className="h-px w-full bg-foreground" />
              </div>
            </div>
            <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
              {summary.safeToSpend.reason ??
                "About per day for the rest of this period: "}
              {summary.safeToSpend.reason ? null : (
                <span className="font-mono font-medium text-foreground">
                  <Money amountMinor={safePerDay} currency={currency} />
                </span>
              )}
            </p>
            <dl className="mt-auto grid grid-cols-1 gap-2 border-t border-border pt-3 font-mono text-xs sm:grid-cols-4 sm:gap-3">
              <div className="flex items-baseline justify-between gap-2 sm:flex-col sm:items-start sm:gap-1">
                <dt className="text-[0.58rem] tracking-[0.16em] text-muted-foreground uppercase">
                  Spending accounts
                </dt>
                <dd className="font-medium">
                  <Money amountMinor={spendingBalance} currency={currency} />
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 sm:flex-col sm:items-start sm:gap-1">
                <dt className="text-[0.58rem] tracking-[0.16em] text-muted-foreground uppercase">
                  Budget left
                </dt>
                <dd className="font-medium">
                  <Money amountMinor={budgetRemaining} currency={currency} />
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 sm:flex-col sm:items-start sm:gap-1">
                <dt className="text-[0.58rem] tracking-[0.16em] text-muted-foreground uppercase">
                  Reserved
                </dt>
                <dd className="font-medium">
                  <Money
                    amountMinor={reservedBillsAndGoals}
                    currency={currency}
                  />
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 sm:flex-col sm:items-start sm:gap-1">
                <dt className="text-[0.58rem] tracking-[0.16em] text-muted-foreground uppercase">
                  Days left
                </dt>
                <dd className="font-medium tabular-nums">
                  {summary.period.remainingDays}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <StatCard
          title="Income"
          value={<Money amountMinor={income} currency={currency} />}
          icon={<RiArrowUpLine />}
          hint="Posted this period"
        />
        <StatCard
          title="Spent"
          value={<Money amountMinor={spending} currency={currency} />}
          icon={<RiArrowDownLine />}
          hint="Transfers excluded"
        />
        <StatCard
          title="Net saved"
          value={<Money amountMinor={netSaved} currency={currency} />}
          hint="Income minus spending"
        />
        <StatCard
          title="Total balance"
          value={<Money amountMinor={totalBalance} currency={currency} />}
          icon={<RiWallet3Line />}
          hint={`${summary.accounts.length} active accounts`}
        />
      </section>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Budget pace</CardTitle>
              <CardDescription>
                {summary.budgetLines.length > 0
                  ? "Tracked limits for this period"
                  : "Set category limits to track your pace"}
              </CardDescription>
            </div>
            <Link
              prefetch={false}
              href="/budgets"
              className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Manage
              <RiArrowRightSLine aria-hidden="true" className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            {summary.budgetLines.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No budgets set yet. Head to Budgets to copy last month or use a
                3-month average.
              </p>
            ) : (
              summary.budgetLines.map((line) => {
                const spent = safeBigIntToNumber(line.spent)
                const limit = safeBigIntToNumber(line.effectiveLimit)
                return (
                  <ProgressBar
                    key={line.categoryId}
                    label={line.categoryName}
                    value={line.percentUsed}
                    valueText={
                      <>
                        <Money amountMinor={spent} currency={currency} /> /{" "}
                        <Money amountMinor={limit} currency={currency} />
                      </>
                    }
                    tone={budgetTone(line.status)}
                  />
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Recent activity</CardTitle>
              <CardDescription>Latest posted entries</CardDescription>
            </div>
            <Link
              prefetch={false}
              href="/transactions"
              className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              All
              <RiArrowRightSLine aria-hidden="true" className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col divide-y divide-border p-0">
            {summary.recentTransactions.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">
                No transactions yet. Use Quick Add to record your first entry.
              </p>
            ) : (
              summary.recentTransactions.map((tx) => {
                const amt = safeBigIntToNumber(tx.amount)
                const signed = tx.type === "EXPENSE" ? -amt : amt
                return (
                  <div
                    key={tx.id}
                    className="flex items-center justify-between gap-3 px-6 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {tx.payee?.name ?? tx.note ?? tx.type}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {tx.date} · {tx.account.name}
                      </p>
                    </div>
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
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Top categories</CardTitle>
              <CardDescription>Where spending went this period</CardDescription>
            </div>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {summary.topCategories.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No spending recorded in this period yet.
              </p>
            ) : (
              summary.topCategories.map((cat) => {
                const spent = safeBigIntToNumber(cat.spent)
                const share =
                  topCategoryTotal > 0 ? (spent / topCategoryTotal) * 100 : 0
                return (
                  <ProgressBar
                    key={cat.categoryId}
                    label={cat.categoryName}
                    value={share}
                    valueText={
                      <Money amountMinor={spent} currency={currency} />
                    }
                    tone="primary"
                  />
                )
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle>Accounts</CardTitle>
              <CardDescription>Live derived balances</CardDescription>
            </div>
            <Link
              prefetch={false}
              href="/accounts"
              className="inline-flex items-center gap-0.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              Manage
              <RiArrowRightSLine aria-hidden="true" className="size-4" />
            </Link>
          </CardHeader>
          <CardContent className="flex flex-col divide-y divide-border p-0">
            {summary.accounts.map((account) => (
              <Link
                key={account.id}
                prefetch={false}
                href={`/accounts/${account.id}`}
                className="flex items-center justify-between gap-3 px-6 py-3 transition-colors hover:bg-muted/40"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{account.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {account.type.replaceAll("_", " ")} · {account.currency}
                  </p>
                </div>
                <span className="font-mono text-sm font-medium tabular-nums">
                  <Money
                    amountMinor={safeBigIntToNumber(account.balance)}
                    currency={account.currency}
                  />
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </>
  )
}
