import type * as React from "react"

import { EmptyState } from "@/components/data-states"
import { PageHeader } from "@/components/page-header"
import { Card, CardContent } from "@/components/ui/card"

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
      <PageHeader title={title} description={description} />
      <Card>
        <CardContent>
          <EmptyState
            icon={icon}
            title={emptyTitle}
            description={emptyDescription}
          />
        </CardContent>
      </Card>
    </>
  )
}

export { SectionPlaceholder }
