import { AiSettingsClient } from "@/features/ai/ai-settings-client"
import { getAiStatus } from "@/server/ai/services"
import { requireActiveContext } from "@/server/page-auth"

export default async function AiSettingsPage() {
  const { ctx } = await requireActiveContext()
  const status = await getAiStatus(ctx)

  return (
    <AiSettingsClient
      initialEnabled={status.enabled}
      configured={status.configured}
      usedToday={status.usedToday}
      dailyLimit={status.dailyLimit}
      canEdit={ctx.role === "OWNER"}
    />
  )
}
