import { RiFileUploadLine } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Import"
      description="Bring in transactions from a CSV or bank statement."
      icon={<RiFileUploadLine />}
      emptyTitle="No import yet"
      emptyDescription="CSV import arrives with the transactions workflow."
    />
  )
}
