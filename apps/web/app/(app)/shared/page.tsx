import { RiGroupLine } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Shared"
      description="Split expenses with a partner, family or a trip group."
      icon={<RiGroupLine />}
      emptyTitle="No shared spaces yet"
      emptyDescription="Shared workspaces arrive once the personal ledger is ready."
    />
  )
}
