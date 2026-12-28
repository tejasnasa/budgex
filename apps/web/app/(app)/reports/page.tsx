import { RiBarChart2Line } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Reports"
      description="Trends, category breakdowns and monthly summaries."
      icon={<RiBarChart2Line />}
      emptyTitle="No reports yet"
      emptyDescription="Reports arrive once there are transactions to summarise."
    />
  )
}
