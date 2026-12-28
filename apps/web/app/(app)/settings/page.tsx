import { RiSettings3Line } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Settings"
      description="Profile, currency, timezone, privacy and AI preferences."
      icon={<RiSettings3Line />}
      emptyTitle="No settings yet"
      emptyDescription="Settings arrive with accounts and sign-in."
    />
  )
}
