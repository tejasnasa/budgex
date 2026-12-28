import { RiChat3Line } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Ask"
      description="Ask questions about your spending in plain language."
      icon={<RiChat3Line />}
      emptyTitle="Ask is switched off"
      emptyDescription="AI stays off until you turn it on in Settings."
    />
  )
}
