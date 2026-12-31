import type * as React from "react"

import { EmptyState } from "@/components/data-states"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"

const EYEBROWS: Record<string, string> = {
  Accounts: "Book · Balances",
  Budgets: "Plan · Monthly limits",
  Goals: "Plan · Savings",
  Bills: "Plan · Recurring",
  Debts: "Plan · Payoff",
  Reports: "Review · Trends",
  Ask: "Review · Questions",
  Import: "Desk · Intake",
  Shared: "Desk · Workspace",
  Settings: "Desk · Preferences",
}

function SectionPlaceholder({
  title,
  description,
  icon,
  emptyTitle,
  emptyDescription,
}: {
  title: string
  description: string
  icon: React.ReactNode
  emptyTitle: string
  emptyDescription: string
}) {
  return (
    <>
      <PageHeader
        eyebrow={EYEBROWS[title] ?? "Budgex ledger"}
        title={title}
        description={description}
      />
      <Card className="border-t-2 border-t-foreground">
        <CardContent>
          <EmptyState
            icon={icon}
            stamp="Blank page"
            stampTone="muted"
            title={emptyTitle}
            description={emptyDescription}
          />
        </CardContent>
      </Card>
    </>
  )
}

export { SectionPlaceholder }
