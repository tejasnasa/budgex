import { SharedClient } from "@/features/shared/shared-client"
import { requireActiveContext } from "@/server/page-auth"
import { getSharedOverview } from "@/server/services/sharing"

export default async function SharedPage() {
  const { ctx } = await requireActiveContext()
  const overview = await getSharedOverview(ctx)

  return (
    <SharedClient
      workspaceName={overview.workspace.name}
      homeCurrency={overview.workspace.homeCurrency}
      canInvite={ctx.role === "OWNER"}
      canSettle={ctx.role !== "VIEWER"}
      members={overview.members}
      invites={overview.invites}
      suggestedSettlements={overview.suggestedSettlements}
      settlements={overview.settlements}
      activity={overview.activity}
    />
  )
}
