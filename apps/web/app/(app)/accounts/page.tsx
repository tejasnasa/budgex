import { PageHeader } from "@/components/page-header"
import { AccountsClient } from "@/features/ledger/accounts-client"
import {
  loadAccountsDto,
  loadCategoriesDto,
  loadCategoryGroupsDto,
} from "@/features/ledger/queries"
import { requireActiveContext } from "@/server/page-auth"

export default async function AccountsPage() {
  const active = await requireActiveContext()
  const { ctx, workspace } = active
  const [accounts, categories, groups] = await Promise.all([
    loadAccountsDto(ctx),
    loadCategoriesDto(ctx, { includeArchived: true }),
    loadCategoryGroupsDto(ctx),
  ])

  return (
    <>
      <PageHeader
        eyebrow="Ledger accounts & categories"
        title="Accounts"
        description="Manage balances, reconcile statements, and organize spending categories."
      />
      <AccountsClient
        accounts={accounts}
        categories={categories}
        groups={groups}
        homeCurrency={workspace.homeCurrency}
      />
    </>
  )
}
