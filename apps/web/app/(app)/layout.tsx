import { todayInTimezone } from "@budgex/core"

import { AppShell } from "@/components/app-shell"
import {
  loadAccountsDto,
  loadCategoriesDto,
  loadPayeesDto,
} from "@/features/ledger/queries"
import { requireActiveContext } from "@/server/page-auth"
import { listUserWorkspaces } from "@/server/services/workspaces"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const active = await requireActiveContext()
  const [accounts, categories, payees, workspaces] = await Promise.all([
    loadAccountsDto(active.ctx),
    loadCategoriesDto(active.ctx),
    loadPayeesDto(active.ctx),
    listUserWorkspaces(active.user.id),
  ])

  return (
    <AppShell
      user={{ name: active.user.name, email: active.user.email }}
      workspace={{
        id: active.workspace.id,
        name: active.workspace.name,
        isDemo: active.workspace.isDemo,
      }}
      workspaces={workspaces}
      ledger={{
        accounts,
        categories,
        payees,
        today: todayInTimezone(active.workspace.timezone),
      }}
    >
      {children}
    </AppShell>
  )
}
