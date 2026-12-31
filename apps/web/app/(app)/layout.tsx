import { todayInTimezone } from "@budgex/core"

import { AppShell } from "@/components/app-shell"
import {
  loadAccountsDto,
  loadCategoriesDto,
  loadPayeesDto,
} from "@/features/ledger/queries"
import { requireActiveContext } from "@/server/page-auth"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const active = await requireActiveContext()
  const [accounts, categories, payees] = await Promise.all([
    loadAccountsDto(active.ctx),
    loadCategoriesDto(active.ctx),
    loadPayeesDto(active.ctx),
  ])

  return (
    <AppShell
      user={{ name: active.user.name, email: active.user.email }}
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
