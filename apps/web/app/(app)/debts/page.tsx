import { todayInTimezone } from "@budgex/core"

import { DebtsClient } from "@/features/planning/debts-client"
import { requireActiveContext } from "@/server/page-auth"
import { listDebts } from "@/server/services/debts"

export default async function DebtsPage() {
  const { ctx, workspace } = await requireActiveContext()
  const startDate = todayInTimezone(workspace.timezone)
  const debts = await listDebts(ctx)

  return (
    <DebtsClient
      homeCurrency={workspace.homeCurrency}
      startDate={startDate}
      debts={debts.map((d) => ({
        id: d.id,
        name: d.name,
        currency: d.currency,
        balance: Number(d.balance),
        aprBps: d.aprBps,
        minimumPayment: Number(d.minimumPayment),
      }))}
    />
  )
}
