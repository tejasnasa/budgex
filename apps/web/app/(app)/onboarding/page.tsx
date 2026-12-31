import { OnboardingClient } from "@/features/onboarding/onboarding-client"
import { requireActiveContext } from "@/server/page-auth"
import { getWorkspace } from "@/server/services/workspaces"

export default async function OnboardingPage() {
  const { ctx } = await requireActiveContext()
  const ws = await getWorkspace(ctx)

  return (
    <OnboardingClient
      initialName={ws.name}
      initialCurrency={ws.homeCurrency}
      initialTimezone={ws.timezone}
      initialMonthStartDay={ws.monthStartDay}
    />
  )
}
