import { RiFlag2Line } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Goals"
      description="Save toward the things that matter and track contributions."
      icon={<RiFlag2Line />}
      emptyTitle="No goals yet"
      emptyDescription="Goals arrive with the data layer and connect to your savings."
    />
  )
}
