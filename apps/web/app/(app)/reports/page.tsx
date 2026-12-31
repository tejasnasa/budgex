import { ReportsClient } from "@/features/reports/reports-client"
import { requireActiveContext } from "@/server/page-auth"
import { getReportsOverview } from "@/server/services/reports"

export default async function ReportsPage() {
  const { ctx } = await requireActiveContext()
  const overview = await getReportsOverview(ctx)

  return (
    <ReportsClient
      homeCurrency={overview.homeCurrency}
      today={overview.today}
      year={overview.year}
      cashFlow={overview.cashFlow.map((row) => ({
        month: row.month,
        income: Number(row.income),
        expense: Number(row.expense),
        net: Number(row.net),
      }))}
      topPayees={overview.topPayees.map((p) => ({
        payeeName: p.payeeName,
        total: Number(p.total),
        count: p.count,
      }))}
      categoryTotals={overview.categoryTotals.map((c) => ({
        name: c.name,
        total: Number(c.total),
      }))}
      heatmap={overview.heatmap.map((d) => ({
        date: d.date,
        amount: Number(d.amount),
        level: d.level,
      }))}
      netWorth={{
        assets: Number(overview.netWorth.assets),
        liabilities: Number(overview.netWorth.liabilities),
        netWorth: Number(overview.netWorth.netWorth),
      }}
      forecastInput={{
        startingBalance: Number(overview.forecastInput.startingBalance),
        dailyVariableSpend: Number(overview.forecastInput.dailyVariableSpend),
        scheduledFlows: overview.forecastInput.scheduledFlows.map((f) => ({
          id: f.id,
          date: f.date,
          type: f.type,
          amount: Number(f.amount),
          label: f.label,
        })),
        rules: overview.forecastInput.rules.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          amount: Number(r.amount),
          frequency: r.frequency,
        })),
      }}
      yearInReview={{
        year: overview.yearInReview.year,
        transactionCount: overview.yearInReview.transactionCount,
        income: Number(overview.yearInReview.income),
        expense: Number(overview.yearInReview.expense),
        netSaved: Number(overview.yearInReview.netSaved),
        topPayee: overview.yearInReview.topPayee,
        topCategory: overview.yearInReview.topCategory,
      }}
    />
  )
}
