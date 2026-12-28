import { RiWallet3Line } from "@remixicon/react"

import { SectionPlaceholder } from "@/components/section-placeholder"

export default function Page() {
  return (
    <SectionPlaceholder
      title="Accounts"
      description="All your bank accounts, wallets, cash and cards in one place."
      icon={<RiWallet3Line />}
      emptyTitle="No accounts yet"
      emptyDescription="Accounts arrive with the data layer so balances always match real transactions."
    />
  )
}
