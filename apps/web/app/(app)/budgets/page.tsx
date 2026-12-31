import { PageHeader } from "@/components/page-header"
import { BudgetsClient } from "@/features/budgets/budgets-client"
import { safeBigIntToNumber } from "@/features/ledger/types"
import { requireActiveContext } from "@/server/page-auth"
import { getBudgetOverview } from "@/server/services/budgets"

export default async function BudgetsPage() {
  const active = await requireActiveContext()
  const overview = await getBudgetOverview(active.ctx)

  return (
    <>
      <PageHeader
        eyebrow={`Budget period · ${overview.period.start} to ${overview.period.end}`}
        title="Budgets"
        description="Monthly limits, pace and rollover calculated directly from posted spending."
      />
      <BudgetsClient
        homeCurrency={overview.homeCurrency}
        monthKey={overview.period.monthKey}
        periodStart={overview.period.start}
        periodEnd={overview.period.end}
        totals={{
          budgeted: safeBigIntToNumber(overview.totals.budgeted),
          effectiveLimit: safeBigIntToNumber(overview.totals.effectiveLimit),
          spent: safeBigIntToNumber(overview.totals.spent),
          remaining: safeBigIntToNumber(overview.totals.remaining),
        }}
        lines={overview.lines.map((line) => ({
          budgetId: line.budgetId,
          categoryId: line.categoryId,
          categoryName: line.categoryName,
          groupName: line.groupName,
          hasBudget: line.hasBudget,
          rollover: line.rollover,
          limit: safeBigIntToNumber(line.limit),
          rolloverIn: safeBigIntToNumber(line.rolloverIn),
          effectiveLimit: safeBigIntToNumber(line.effectiveLimit),
          spent: safeBigIntToNumber(line.spent),
          remaining: safeBigIntToNumber(line.remaining),
          percentUsed: line.percentUsed,
          status: line.status,
        }))}
      />
    </>
  )
}
