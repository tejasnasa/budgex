import { todayInTimezone } from "@budgex/core"

import { PageHeader } from "@/components/page-header"
import {
  loadAccountsDto,
  loadCategoriesDto,
  loadPayeesDto,
  loadSavedViewsDto,
  loadTagsDto,
  loadTransactionsDto,
} from "@/features/ledger/queries"
import { TransactionsClient } from "@/features/ledger/transactions-client"
import { requireActiveContext } from "@/server/page-auth"

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}) {
  const active = await requireActiveContext()
  const { ctx, workspace } = active
  const raw = await searchParams
  const pick = (key: string) => {
    const value = raw[key]
    return typeof value === "string" ? value : ""
  }

  const rawType = pick("type")
  const validType =
    rawType === "EXPENSE" ||
    rawType === "INCOME" ||
    rawType === "TRANSFER" ||
    rawType === "ADJUSTMENT"
      ? rawType
      : null

  const filters = {
    search: pick("search"),
    accountId: pick("accountId"),
    categoryId: pick("categoryId"),
    tagId: pick("tagId"),
    type: validType ?? "",
    dateFrom: pick("dateFrom"),
    dateTo: pick("dateTo"),
  }

  const [accounts, categories, payees, tags, savedViews, page] =
    await Promise.all([
      loadAccountsDto(ctx),
      loadCategoriesDto(ctx),
      loadPayeesDto(ctx),
      loadTagsDto(ctx),
      loadSavedViewsDto(ctx),
      loadTransactionsDto(ctx, {
        limit: 50,
        search: filters.search || null,
        accountId: filters.accountId || null,
        categoryId: filters.categoryId || null,
        tagId: filters.tagId || null,
        type: validType,
        dateFrom: filters.dateFrom || null,
        dateTo: filters.dateTo || null,
      }),
    ])

  return (
    <>
      <PageHeader
        eyebrow="General ledger · All accounts"
        title="Transactions"
        description="Every entry in and out, grouped by day. Filters live in the URL."
      />
      <TransactionsClient
        initialItems={page.items}
        initialNextCursor={page.nextCursor}
        initialHasMore={page.hasMore}
        accounts={accounts}
        categories={categories}
        payees={payees}
        tags={tags}
        savedViews={savedViews}
        homeCurrency={workspace.homeCurrency}
        today={todayInTimezone(workspace.timezone)}
        initialFilters={filters}
      />
    </>
  )
}
