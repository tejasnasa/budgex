import { formatCalendarDate } from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import {
  getAccountWithBalance,
  listAccountsWithBalances,
} from "@/server/services/accounts"
import {
  listCategories,
  listCategoryGroups,
} from "@/server/services/categories"
import {
  listPayees,
  listSavedViews,
  listTags,
} from "@/server/services/payees-tags"
import {
  queryTransactions,
  type TransactionFilterOptions,
} from "@/server/services/transactions"
import {
  safeBigIntToNumber,
  type AccountDto,
  type CategoryDto,
  type CategoryGroupDto,
  type PayeeDto,
  type SavedViewDto,
  type TagDto,
  type TransactionDto,
} from "./types"

export async function loadAccountsDto(
  ctx: ServiceContext,
  options: { includeArchived?: boolean } = {}
): Promise<AccountDto[]> {
  const rows = await listAccountsWithBalances(ctx, options)
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    openingBalance: safeBigIntToNumber(row.openingBalance),
    balance: safeBigIntToNumber(row.balance),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
  }))
}

export async function loadAccountDto(
  ctx: ServiceContext,
  accountId: string
): Promise<AccountDto> {
  const row = await getAccountWithBalance(ctx, accountId)
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    openingBalance: safeBigIntToNumber(row.openingBalance),
    balance: safeBigIntToNumber(row.balance),
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
  }
}

export async function loadCategoriesDto(
  ctx: ServiceContext,
  options: { includeArchived?: boolean } = {}
): Promise<CategoryDto[]> {
  const rows = await listCategories(ctx, options)
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    kind: row.kind,
    groupId: row.groupId,
    groupName: row.group?.name ?? null,
    icon: row.icon,
    color: row.color,
    archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
  }))
}

export async function loadCategoryGroupsDto(
  ctx: ServiceContext
): Promise<CategoryGroupDto[]> {
  const rows = await listCategoryGroups(ctx)
  return rows.map((row) => ({ id: row.id, name: row.name }))
}

export async function loadPayeesDto(ctx: ServiceContext): Promise<PayeeDto[]> {
  const rows = await listPayees(ctx)
  return rows.map((row) => ({ id: row.id, name: row.name }))
}

export async function loadTagsDto(ctx: ServiceContext): Promise<TagDto[]> {
  const rows = await listTags(ctx)
  return rows.map((row) => ({ id: row.id, name: row.name }))
}

export async function loadSavedViewsDto(
  ctx: ServiceContext
): Promise<SavedViewDto[]> {
  const rows = await listSavedViews(ctx)
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    filters:
      typeof row.filters === "object" && row.filters !== null
        ? Object.fromEntries(
            Object.entries(row.filters as Record<string, unknown>).filter(
              (entry): entry is [string, string] => typeof entry[1] === "string"
            )
          )
        : {},
  }))
}

export async function loadTransactionsDto(
  ctx: ServiceContext,
  options: TransactionFilterOptions = {}
): Promise<{
  items: TransactionDto[]
  nextCursor: string | null
  hasMore: boolean
}> {
  const result = await queryTransactions(ctx, options)
  return {
    nextCursor: result.nextCursor,
    hasMore: result.hasMore,
    items: result.items.map((row) => ({
      id: row.id,
      accountId: row.accountId,
      accountName: row.account.name,
      type: row.type,
      amount: safeBigIntToNumber(row.amount),
      currency: row.currency,
      homeAmount: safeBigIntToNumber(row.homeAmount),
      date: formatCalendarDate(row.date),
      payeeId: row.payeeId,
      payeeName: row.payee?.name ?? null,
      note: row.note,
      status: row.status,
      transferId: row.transferId,
      splits: row.splits.map((split) => ({
        id: split.id,
        categoryId: split.categoryId,
        categoryName: split.category.name,
        categoryIcon: split.category.icon,
        categoryColor: split.category.color,
        amount: safeBigIntToNumber(split.amount),
      })),
      tags: row.tags.map((item) => ({
        id: item.tag.id,
        name: item.tag.name,
      })),
    })),
  }
}
