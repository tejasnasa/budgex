import { notFound } from "next/navigation"
import { todayInTimezone } from "@budgex/core"

import { PageHeader } from "@/components/page-header"
import { AccountDetailClient } from "@/features/ledger/account-detail-client"
import { loadAccountDto, loadTransactionsDto } from "@/features/ledger/queries"
import { NotFoundError } from "@/server/errors"
import { requireActiveContext } from "@/server/page-auth"

export default async function AccountDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const active = await requireActiveContext()
  const { ctx, workspace } = active

  let account
  try {
    account = await loadAccountDto(ctx, id)
  } catch (error) {
    if (error instanceof NotFoundError) notFound()
    throw error
  }

  const transactions = await loadTransactionsDto(ctx, {
    accountId: account.id,
    limit: 50,
  })

  return (
    <>
      <PageHeader
        eyebrow="Account ledger"
        title={account.name}
        description="Derived balance and statement reconciliation for this account."
      />
      <AccountDetailClient
        account={account}
        transactions={transactions.items}
        today={todayInTimezone(workspace.timezone)}
      />
    </>
  )
}
