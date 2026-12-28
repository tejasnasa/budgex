import { PageHeader } from "@/components/page-header"
import { TransactionsView } from "@/components/transactions-view"
import { TRANSACTIONS } from "@/lib/sample-data"

export default function TransactionsPage() {
  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every rupee in and out, newest first. Sample data for the draft screen."
      />
      <TransactionsView transactions={TRANSACTIONS} />
    </>
  )
}
