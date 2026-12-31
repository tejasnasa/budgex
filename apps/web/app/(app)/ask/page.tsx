import { AskClient } from "@/features/ai/ask-client"
import { getAiStatus } from "@/server/ai/services"
import { requireActiveContext } from "@/server/page-auth"

export default async function AskPage() {
  const { ctx } = await requireActiveContext()
  const status = await getAiStatus(ctx)

  return (
    <AskClient
      enabled={status.enabled}
      configured={status.configured}
      usedToday={status.usedToday}
      dailyLimit={status.dailyLimit}
    />
  )
}
