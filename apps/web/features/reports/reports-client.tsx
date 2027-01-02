"use client"

import * as React from "react"
import { forecastBalance } from "@budgex/core"
import { RiEyeLine, RiEyeOffLine } from "@remixicon/react"

import { Money } from "@/components/money"
import { ProgressBar } from "@/components/progress-bar"
import { StatCard } from "@/components/stat-card"
import { Button } from "@/components/ui/button"

type ReportTab =
  "cashflow" | "categories" | "networth" | "forecast" | "heatmap" | "year"

export interface ReportsClientProps {
  homeCurrency: string
  today: string
  year: string
  cashFlow: Array<{
    month: string
    income: number
    expense: number
    net: number
  }>
  topPayees: Array<{ payeeName: string; total: number; count: number }>
  categoryTotals: Array<{ name: string; total: number }>
  heatmap: Array<{ date: string; amount: number; level: 0 | 1 | 2 | 3 | 4 }>
  netWorth: { assets: number; liabilities: number; netWorth: number }
  forecastInput: {
    startingBalance: number
    dailyVariableSpend: number
    scheduledFlows: Array<{
      id: string
      date: string
      type: "EXPENSE" | "INCOME"
      amount: number
      label: string
    }>
    rules: Array<{
      id: string
      name: string
      type: string
      amount: number
      frequency: string
    }>
  }
  yearInReview: {
    year: string
    transactionCount: number
    income: number
    expense: number
    netSaved: number
    topPayee: string | null
    topCategory: string | null
  }
}

const HEATMAP_LEVEL_CLASS = [
  "bg-muted/40",
  "bg-positive/25",
  "bg-positive/50",
  "bg-positive/75",
  "bg-positive",
]

const TABS: Array<{ id: ReportTab; label: string }> = [
  { id: "cashflow", label: "Cash flow" },
  { id: "categories", label: "Categories" },
  { id: "networth", label: "Net worth" },
  { id: "forecast", label: "Forecast" },
  { id: "heatmap", label: "Heatmap" },
  { id: "year", label: "Year in review" },
]

export function ReportsClient(props: ReportsClientProps) {
  const [tab, setTab] = React.useState<ReportTab>("cashflow")
  const [excludedRuleIds, setExcludedRuleIds] = React.useState<string[]>([])
  const [showYearAmounts, setShowYearAmounts] = React.useState(false)

  const liveForecast = React.useMemo(
    () =>
      forecastBalance({
        startingBalance: BigInt(props.forecastInput.startingBalance),
        startDate: props.today,
        days: 90,
        scheduledFlows: props.forecastInput.scheduledFlows.map((f) => ({
          ...f,
          amount: BigInt(f.amount),
        })),
        dailyVariableSpend: BigInt(props.forecastInput.dailyVariableSpend),
        excludedFlowIds: excludedRuleIds,
      }),
    [props.forecastInput, props.today, excludedRuleIds]
  )

  const totalCategorySpend = props.categoryTotals.reduce(
    (s, c) => s + c.total,
    0
  )

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Reports
        </h1>
        <p className="text-sm text-muted-foreground">
          Cash flow, net worth, 90-day forecast with what-if toggles, spending
          heatmap, and year in review.
        </p>
      </div>

      <div
        className="flex flex-wrap gap-1 border-b border-border pb-2"
        role="tablist"
      >
        {TABS.map((t) => (
          <Button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            size="sm"
            variant={tab === t.id ? "default" : "ghost"}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {tab === "cashflow" ? (
        <section className="space-y-4">
          {props.cashFlow.length === 0 ? (
            <p className="border border-border bg-card p-6 text-sm text-muted-foreground">
              Add income or expense transactions to see monthly cash flow.
            </p>
          ) : (
            <div className="overflow-x-auto border border-border bg-card">
              <table className="w-full text-left font-mono text-sm">
                <thead className="border-b border-border text-xs text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-2">Month</th>
                    <th className="px-4 py-2 text-right">Income</th>
                    <th className="px-4 py-2 text-right">Expenses</th>
                    <th className="px-4 py-2 text-right">Net</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {props.cashFlow.map((row) => (
                    <tr key={row.month}>
                      <td className="px-4 py-2">{row.month}</td>
                      <td className="px-4 py-2 text-right text-positive">
                        <Money
                          amountMinor={row.income}
                          currency={props.homeCurrency}
                        />
                      </td>
                      <td className="px-4 py-2 text-right">
                        <Money
                          amountMinor={row.expense}
                          currency={props.homeCurrency}
                        />
                      </td>
                      <td
                        className={`px-4 py-2 text-right font-semibold ${row.net < 0 ? "text-negative" : "text-positive"}`}
                      >
                        <Money
                          amountMinor={row.net}
                          currency={props.homeCurrency}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {props.topPayees.length > 0 ? (
            <div className="space-y-2 border border-border bg-card p-4">
              <h2 className="font-heading text-base font-semibold">
                Top payees
              </h2>
              <div className="divide-y divide-border">
                {props.topPayees.map((p) => (
                  <div
                    key={p.payeeName}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <span>
                      {p.payeeName}{" "}
                      <span className="text-xs text-muted-foreground">
                        ({p.count} tx)
                      </span>
                    </span>
                    <Money
                      amountMinor={p.total}
                      currency={props.homeCurrency}
                      className="font-mono"
                    />
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "categories" ? (
        <section className="space-y-4 border border-border bg-card p-4">
          {props.categoryTotals.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No categorized expenses yet.
            </p>
          ) : (
            props.categoryTotals.map((cat) => {
              const pct =
                totalCategorySpend > 0
                  ? Math.round((cat.total / totalCategorySpend) * 100)
                  : 0
              return (
                <ProgressBar
                  key={cat.name}
                  label={cat.name}
                  value={pct}
                  valueText={`${pct}% · ${props.homeCurrency} ${(cat.total / 100).toFixed(0)}`}
                  tone="primary"
                />
              )
            })
          )}
        </section>
      ) : null}

      {tab === "networth" ? (
        <section className="grid gap-4 md:grid-cols-3">
          <StatCard
            title="Assets"
            value={
              <Money
                amountMinor={props.netWorth.assets}
                currency={props.homeCurrency}
              />
            }
            hint="Positive cash, bank, savings, and investment balances"
          />
          <StatCard
            title="Liabilities"
            value={
              <Money
                amountMinor={props.netWorth.liabilities}
                currency={props.homeCurrency}
              />
            }
            hint="Credit cards, loans, and tracked debts"
          />
          <StatCard
            title="Net worth"
            value={
              <Money
                amountMinor={props.netWorth.netWorth}
                currency={props.homeCurrency}
              />
            }
            hint={`Calculated as of ${props.today}`}
          />
        </section>
      ) : null}

      {tab === "forecast" ? (
        <section className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <StatCard
              title="Projected in 90 days"
              value={
                <Money
                  amountMinor={Number(liveForecast.endingBalance)}
                  currency={props.homeCurrency}
                />
              }
              hint={`Starting from ${props.today}`}
            />
            <StatCard
              title="Lowest balance"
              value={
                <Money
                  amountMinor={Number(liveForecast.lowestBalance)}
                  currency={props.homeCurrency}
                />
              }
              hint={`On ${liveForecast.lowestDate}`}
            />
            <StatCard
              title="Shortfall warning"
              value={
                liveForecast.firstShortfallDate
                  ? liveForecast.firstShortfallDate
                  : "None"
              }
              hint={
                liveForecast.firstShortfallDate
                  ? "Projected to dip below zero"
                  : "Balance stays positive for 90 days"
              }
            />
          </div>

          {props.forecastInput.rules.length > 0 ? (
            <div className="space-y-2 border border-border bg-card p-4">
              <h2 className="font-heading text-base font-semibold">
                What-if toggles (not saved)
              </h2>
              <p className="text-xs text-muted-foreground">
                Toggle off recurring items to see how your 90-day forecast
                changes.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {props.forecastInput.rules.map((rule) => {
                  const excluded = excludedRuleIds.includes(rule.id)
                  return (
                    <Button
                      key={rule.id}
                      size="sm"
                      variant={excluded ? "outline" : "secondary"}
                      onClick={() =>
                        setExcludedRuleIds((prev) =>
                          prev.includes(rule.id)
                            ? prev.filter((id) => id !== rule.id)
                            : [...prev, rule.id]
                        )
                      }
                    >
                      {excluded ? "Excluded: " : "Included: "}
                      {rule.name}
                    </Button>
                  )
                })}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "heatmap" ? (
        <section className="space-y-3 border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">
            Last 12 weeks of daily spending intensity ({props.homeCurrency}).
          </p>
          <div className="grid grid-cols-7 gap-1.5 sm:grid-cols-14">
            {props.heatmap.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${props.homeCurrency} ${(day.amount / 100).toFixed(2)}`}
                className={`aspect-square border border-border/50 ${HEATMAP_LEVEL_CLASS[day.level]}`}
              />
            ))}
          </div>
        </section>
      ) : null}

      {tab === "year" ? (
        <section className="space-y-4 border border-border bg-card p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-heading text-xl font-semibold">
                {props.yearInReview.year} Year in Review
              </h2>
              <p className="text-xs text-muted-foreground">
                Amounts are hidden by default so you can safely share this
                summary.
              </p>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowYearAmounts((v) => !v)}
            >
              {showYearAmounts ? (
                <RiEyeOffLine className="size-4" aria-hidden />
              ) : (
                <RiEyeLine className="size-4" aria-hidden />
              )}
              {showYearAmounts ? "Hide amounts" : "Show amounts"}
            </Button>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              title="Transactions logged"
              value={String(props.yearInReview.transactionCount)}
            />
            <StatCard
              title="Total saved"
              value={
                showYearAmounts ? (
                  <Money
                    amountMinor={props.yearInReview.netSaved}
                    currency={props.homeCurrency}
                  />
                ) : (
                  "••••••"
                )
              }
            />
            <StatCard
              title="Top category"
              value={props.yearInReview.topCategory ?? "—"}
              hint={
                props.yearInReview.topPayee
                  ? `Top payee: ${props.yearInReview.topPayee}`
                  : undefined
              }
            />
          </div>
        </section>
      ) : null}
    </div>
  )
}
