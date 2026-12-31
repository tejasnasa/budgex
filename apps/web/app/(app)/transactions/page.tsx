import { PageHeader } from "@/components/page-header"
import { Stamp } from "@/components/stamp"
import { TransactionsView } from "@/components/transactions-view"
import { TRANSACTIONS } from "@/lib/sample-data"

export default function TransactionsPage() {
  return (
    <>
      <PageHeader
        eyebrow="General ledger · All accounts"
        title="Transactions"
        description="Every rupee in and out, newest first. Sample data for the draft screen."
        actions={
          <Stamp tone="muted" rotate="right">
            Sample ledger
          </Stamp>
        }
      />
      <TransactionsView transactions={TRANSACTIONS} />
    </>
  )
}
