import { RiCalendarLine } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Bills"
      description="Upcoming bills and reminders so nothing is paid late."
      icon={<RiCalendarLine />}
      emptyTitle="No bills yet"
      emptyDescription="Bills arrive with recurring transactions and reminders."
    />
  )
}
