import { RiPieChart2Line } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Budgets"
      description="Set a monthly limit per category and watch the pace."
      icon={<RiPieChart2Line />}
      emptyTitle="No budgets yet"
      emptyDescription="Budgets arrive with the data layer and connect to your categories."
    />
  )
}
