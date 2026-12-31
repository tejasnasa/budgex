import { todayInTimezone } from "@budgex/core"

import { GoalsClient } from "@/features/planning/goals-client"
import { requireActiveContext } from "@/server/page-auth"
import { listGoals } from "@/server/services/goals"

export default async function GoalsPage() {
  const { ctx, workspace } = await requireActiveContext()
  const today = todayInTimezone(workspace.timezone)
  const goals = await listGoals(ctx, today)

  return (
    <GoalsClient
      homeCurrency={workspace.homeCurrency}
      today={today}
      goals={goals.map((g) => ({
        id: g.id,
        name: g.name,
        currency: g.currency,
        targetAmount: Number(g.targetAmount),
        contributedAmount: Number(g.contributedAmount),
        remainingAmount: Number(g.progress.remainingAmount),
        percentComplete: g.progress.percentComplete,
        isMet: g.progress.isMet,
        deadline: g.deadline,
        projectedDate: g.progress.projectedDate,
        plannedMonthly: Number(g.plannedMonthly),
        roundUpMultiple: Number(g.roundUpMultiple),
        status: g.status,
        note: g.note,
      }))}
    />
  )
}
