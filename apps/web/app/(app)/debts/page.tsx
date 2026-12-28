import { RiHandCoinLine } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Debts"
      description="What you owe and what is owed to you, with a payoff plan."
      icon={<RiHandCoinLine />}
      emptyTitle="No debts yet"
      emptyDescription="Debts arrive once accounts and transactions exist."
    />
  )
}
