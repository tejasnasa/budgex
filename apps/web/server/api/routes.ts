import { z } from "zod"

import type { ServiceContext } from "@/server/context"
import {
  archiveAccount,
  createAccount,
  getAccountWithBalance,
  listAccountsWithBalances,
  reconcileAccount,
  updateAccount,
} from "@/server/services/accounts"
import {
  applyAverageBudgets,
  copyPreviousMonthBudgets,
  deleteBudget,
  getBudgetOverview,
  getDashboardSummary,
  upsertBudget,
} from "@/server/services/budgets"
import {
  archiveCategory,
  createCategory,
  createCategoryGroup,
  getCategory,
  listCategories,
  listCategoryGroups,
  mergeCategories,
  unarchiveCategory,
  updateCategory,
} from "@/server/services/categories"
import {
  createSavedView,
  deleteSavedView,
  ensurePayee,
  ensureTag,
  listPayees,
  listSavedViews,
  listTags,
} from "@/server/services/payees-tags"
import {
  getProfile,
  listSessions,
  revokeSession,
  updateProfile,
} from "@/server/services/profile"
import {
  bulkUpdateTransactions,
  createTransaction,
  createTransfer,
  deleteTransaction,
  duplicateTransaction,
  getTransaction,
  queryTransactions,
  restoreTransaction,
  updateTransaction,
} from "@/server/services/transactions"
import { getWorkspace, updateWorkspace } from "@/server/services/workspaces"

export type ApiMethod = "GET" | "POST" | "PATCH" | "DELETE"

export type ApiResource =
  | "account"
  | "category"
  | "transaction"
  | "session"
  | "payee"
  | "tag"
  | "savedView"
  | "budget"

export type ApiAccess =
  | { kind: "self"; resource?: "session" }
  | {
      kind: "workspace"
      resource: "workspace" | ApiResource
      write: boolean
      ownerOnly?: boolean
    }

export interface IsolationFixtures {
  accountId: string
  categoryId: string
  groupId: string
  transactionId: string
  sessionId: string
  savedViewId: string
  budgetId: string
}

export interface ApiHandlerInput<TBody> {
  request: Request
  ctx: ServiceContext
  params: Record<string, string>
  body: TBody
}

export interface ApiRoute<TBody = undefined> {
  method: ApiMethod
  /** Path below /api/v1, with :id style parameters. */
  path: string
  access: ApiAccess
  status?: number
  body?: z.ZodType<TBody>
  /** Valid body for automatic cross-workspace isolation checks on :id routes. */
  probeBody?: unknown
  /** Body that points at another workspace's records for collection creates. */
  foreignBody?: (fixtures: IsolationFixtures) => unknown
  handler: (input: ApiHandlerInput<TBody>) => Promise<unknown>
}

const amount = z
  .number()
  .int()
  .refine((value) => Number.isSafeInteger(value), "Amount is out of range.")
  .transform((value) => BigInt(value))

const positiveAmount = amount.refine(
  (value) => value > BigInt(0),
  "Amount must be greater than zero."
)

const currency = z
  .string()
  .regex(/^[A-Za-z]{3}$/, "Use a three-letter currency code.")
  .transform((value) => value.toUpperCase())

const accountType = z.enum([
  "CASH",
  "BANK",
  "SAVINGS",
  "CREDIT_CARD",
  "WALLET",
  "INVESTMENT",
  "LOAN",
  "OTHER",
])

const categoryKind = z.enum(["EXPENSE", "INCOME"])
const transactionType = z.enum([
  "EXPENSE",
  "INCOME",
  "TRANSFER",
  "ADJUSTMENT",
])
const transactionStatus = z.enum(["PENDING", "POSTED"])
const calendarDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date in YYYY-MM-DD format.")

const nonEmptyText = z.string().trim().min(1).max(120)

export const API_ROUTES: ApiRoute<unknown>[] = [
  {
    method: "GET",
    path: "/me",
    access: { kind: "self" },
    handler: async ({ ctx }) => ({
      user: await getProfile(ctx),
      workspace: await getWorkspace(ctx),
      role: ctx.role,
    }),
  },
  {
    method: "PATCH",
    path: "/me",
    access: { kind: "self" },
    body: z.object({ name: z.string().trim().min(1).max(80) }),
    handler: async ({ ctx, body }) => {
      const input = body as { name: string }
      return { user: await updateProfile(ctx, { name: input.name }) }
    },
  },
  {
    method: "GET",
    path: "/workspace",
    access: { kind: "workspace", resource: "workspace", write: false },
    handler: async ({ ctx }) => getWorkspace(ctx),
  },
  {
    method: "PATCH",
    path: "/workspace",
    access: {
      kind: "workspace",
      resource: "workspace",
      write: true,
      ownerOnly: true,
    },
    body: z.object({
      name: nonEmptyText.optional(),
      homeCurrency: currency.optional(),
      timezone: z.string().trim().min(1).max(80).optional(),
      monthStartDay: z.number().int().min(1).max(28).optional(),
    }),
    handler: async ({ ctx, body }) => {
      const input = body as {
        name?: string
        homeCurrency?: string
        timezone?: string
        monthStartDay?: number
      }
      return updateWorkspace(ctx, input)
    },
  },
  {
    method: "GET",
    path: "/sessions",
    access: { kind: "self" },
    handler: async ({ ctx }) => ({ sessions: await listSessions(ctx) }),
  },
  {
    method: "DELETE",
    path: "/sessions/:id",
    access: { kind: "self", resource: "session" },
    handler: async ({ ctx, params }) =>
      revokeSession(ctx, params.id ?? ""),
  },
  {
    method: "GET",
    path: "/accounts",
    access: { kind: "workspace", resource: "account", write: false },
    handler: async ({ ctx, request }) => {
      const includeArchived =
        new URL(request.url).searchParams.get("includeArchived") === "true"
      return { accounts: await listAccountsWithBalances(ctx, { includeArchived }) }
    },
  },
  {
    method: "POST",
    path: "/accounts",
    access: { kind: "workspace", resource: "account", write: true },
    status: 201,
    body: z.object({
      name: nonEmptyText,
      type: accountType,
      currency: currency.optional(),
      openingBalance: amount.optional(),
    }),
    handler: async ({ ctx, body }) => {
      const input = body as {
        name: string
        type:
          | "CASH"
          | "BANK"
          | "SAVINGS"
          | "CREDIT_CARD"
          | "WALLET"
          | "INVESTMENT"
          | "LOAN"
          | "OTHER"
        currency?: string
        openingBalance?: bigint
      }
      return { account: await createAccount(ctx, input) }
    },
  },
  {
    method: "GET",
    path: "/accounts/:id",
    access: { kind: "workspace", resource: "account", write: false },
    handler: async ({ ctx, params }) => getAccountWithBalance(ctx, params.id ?? ""),
  },
  {
    method: "POST",
    path: "/accounts/:id/reconcile",
    access: { kind: "workspace", resource: "account", write: true },
    probeBody: { actualBalance: 0, date: "2026-12-31" },
    body: z.object({
      actualBalance: amount,
      date: calendarDate,
      note: z.string().trim().max(500).nullable().optional(),
    }),
    handler: async ({ ctx, params, body }) => {
      const input = body as {
        actualBalance: bigint
        date: string
        note?: string | null
      }
      return reconcileAccount(ctx, params.id ?? "", input)
    },
  },
  {
    method: "PATCH",
    path: "/accounts/:id",
    access: { kind: "workspace", resource: "account", write: true },
    probeBody: { name: "Taken by another workspace" },
    body: z.object({
      name: nonEmptyText.optional(),
      type: accountType.optional(),
      currency: currency.optional(),
      openingBalance: amount.optional(),
    }),
    handler: async ({ ctx, params, body }) => {
      const input = body as {
        name?: string
        type?:
          | "CASH"
          | "BANK"
          | "SAVINGS"
          | "CREDIT_CARD"
          | "WALLET"
          | "INVESTMENT"
          | "LOAN"
          | "OTHER"
        currency?: string
        openingBalance?: bigint
      }
      return { account: await updateAccount(ctx, params.id ?? "", input) }
    },
  },
  {
    method: "DELETE",
    path: "/accounts/:id",
    access: { kind: "workspace", resource: "account", write: true },
    handler: async ({ ctx, params }) => archiveAccount(ctx, params.id ?? ""),
  },
  {
    method: "GET",
    path: "/categories",
    access: { kind: "workspace", resource: "category", write: false },
    handler: async ({ ctx, request }) => {
      const includeArchived =
        new URL(request.url).searchParams.get("includeArchived") === "true"
      return { categories: await listCategories(ctx, { includeArchived }) }
    },
  },
  {
    method: "GET",
    path: "/category-groups",
    access: { kind: "workspace", resource: "category", write: false },
    handler: async ({ ctx }) => ({ groups: await listCategoryGroups(ctx) }),
  },
  {
    method: "POST",
    path: "/category-groups",
    access: { kind: "workspace", resource: "category", write: true },
    status: 201,
    body: z.object({ name: nonEmptyText }),
    handler: async ({ ctx, body }) => {
      const input = body as { name: string }
      return { group: await createCategoryGroup(ctx, input.name) }
    },
  },
  {
    method: "POST",
    path: "/categories",
    access: { kind: "workspace", resource: "category", write: true },
    status: 201,
    body: z.object({
      name: nonEmptyText,
      kind: categoryKind,
      groupId: z.string().min(1).nullable().optional(),
      icon: z.string().trim().max(40).nullable().optional(),
      color: z.string().trim().max(40).nullable().optional(),
    }),
    foreignBody: (fixtures) => ({
      name: "Taken by another workspace",
      kind: "EXPENSE",
      groupId: fixtures.groupId,
    }),
    handler: async ({ ctx, body }) => {
      const input = body as {
        name: string
        kind: "EXPENSE" | "INCOME"
        groupId?: string | null
        icon?: string | null
        color?: string | null
      }
      return { category: await createCategory(ctx, input) }
    },
  },
  {
    method: "GET",
    path: "/categories/:id",
    access: { kind: "workspace", resource: "category", write: false },
    handler: async ({ ctx, params }) => getCategory(ctx, params.id ?? ""),
  },
  {
    method: "PATCH",
    path: "/categories/:id",
    access: { kind: "workspace", resource: "category", write: true },
    probeBody: { name: "Taken by another workspace" },
    body: z.object({
      name: nonEmptyText.optional(),
      kind: categoryKind.optional(),
      groupId: z.string().min(1).nullable().optional(),
      icon: z.string().trim().max(40).nullable().optional(),
      color: z.string().trim().max(40).nullable().optional(),
    }),
    handler: async ({ ctx, params, body }) => {
      const input = body as {
        name?: string
        kind?: "EXPENSE" | "INCOME"
        groupId?: string | null
        icon?: string | null
        color?: string | null
      }
      return { category: await updateCategory(ctx, params.id ?? "", input) }
    },
  },
  {
    method: "DELETE",
    path: "/categories/:id",
    access: { kind: "workspace", resource: "category", write: true },
    handler: async ({ ctx, params }) =>
      archiveCategory(ctx, params.id ?? ""),
  },
  {
    method: "POST",
    path: "/categories/:id/unarchive",
    access: { kind: "workspace", resource: "category", write: true },
    handler: async ({ ctx, params }) =>
      unarchiveCategory(ctx, params.id ?? ""),
  },
  {
    method: "POST",
    path: "/categories/:id/merge",
    access: { kind: "workspace", resource: "category", write: true },
    probeBody: { targetCategoryId: "missing-target" },
    body: z.object({ targetCategoryId: z.string().min(1) }),
    handler: async ({ ctx, params, body }) => {
      const input = body as { targetCategoryId: string }
      return mergeCategories(ctx, params.id ?? "", input.targetCategoryId)
    },
  },
  {
    method: "GET",
    path: "/payees",
    access: { kind: "workspace", resource: "payee", write: false },
    handler: async ({ ctx }) => ({ payees: await listPayees(ctx) }),
  },
  {
    method: "POST",
    path: "/payees",
    access: { kind: "workspace", resource: "payee", write: true },
    status: 201,
    body: z.object({ name: nonEmptyText }),
    handler: async ({ ctx, body }) => {
      const input = body as { name: string }
      return { payee: await ensurePayee(ctx, input.name) }
    },
  },
  {
    method: "GET",
    path: "/tags",
    access: { kind: "workspace", resource: "tag", write: false },
    handler: async ({ ctx }) => ({ tags: await listTags(ctx) }),
  },
  {
    method: "POST",
    path: "/tags",
    access: { kind: "workspace", resource: "tag", write: true },
    status: 201,
    body: z.object({ name: nonEmptyText }),
    handler: async ({ ctx, body }) => {
      const input = body as { name: string }
      return { tag: await ensureTag(ctx, input.name) }
    },
  },
  {
    method: "GET",
    path: "/saved-views",
    access: { kind: "workspace", resource: "savedView", write: false },
    handler: async ({ ctx }) => ({ views: await listSavedViews(ctx) }),
  },
  {
    method: "POST",
    path: "/saved-views",
    access: { kind: "workspace", resource: "savedView", write: true },
    status: 201,
    body: z.object({
      name: nonEmptyText,
      filters: z.record(z.string(), z.unknown()),
    }),
    handler: async ({ ctx, body }) => {
      const input = body as { name: string; filters: Record<string, string> }
      return { view: await createSavedView(ctx, input) }
    },
  },
  {
    method: "DELETE",
    path: "/saved-views/:id",
    access: { kind: "workspace", resource: "savedView", write: true },
    handler: async ({ ctx, params }) =>
      deleteSavedView(ctx, params.id ?? ""),
  },
  {
    method: "GET",
    path: "/budgets",
    access: { kind: "workspace", resource: "budget", write: false },
    handler: async ({ ctx, request }) => {
      const date = new URL(request.url).searchParams.get("date") ?? undefined
      return getBudgetOverview(ctx, date)
    },
  },
  {
    method: "POST",
    path: "/budgets",
    access: { kind: "workspace", resource: "budget", write: true },
    status: 201,
    body: z.object({
      categoryId: z.string().min(1),
      month: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
      limit: amount.refine((v) => v >= BigInt(0), "Limit must be zero or more."),
      rollover: z.boolean().optional(),
    }),
    foreignBody: (fixtures) => ({
      categoryId: fixtures.categoryId,
      month: "2026-12",
      limit: 10000,
    }),
    handler: async ({ ctx, body }) => {
      const input = body as {
        categoryId: string
        month: string
        limit: bigint
        rollover?: boolean
      }
      return { budget: await upsertBudget(ctx, input) }
    },
  },
  {
    method: "DELETE",
    path: "/budgets/:id",
    access: { kind: "workspace", resource: "budget", write: true },
    handler: async ({ ctx, params }) => deleteBudget(ctx, params.id ?? ""),
  },
  {
    method: "POST",
    path: "/budgets/copy-last-month",
    access: { kind: "workspace", resource: "budget", write: true },
    body: z.object({ month: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/) }),
    handler: async ({ ctx, body }) => {
      const input = body as { month: string }
      return copyPreviousMonthBudgets(ctx, input.month)
    },
  },
  {
    method: "POST",
    path: "/budgets/apply-average",
    access: { kind: "workspace", resource: "budget", write: true },
    body: z.object({
      month: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/),
      monthsBack: z.number().int().min(1).max(12).optional(),
    }),
    handler: async ({ ctx, body }) => {
      const input = body as { month: string; monthsBack?: number }
      return applyAverageBudgets(ctx, input.month, input.monthsBack)
    },
  },
  {
    method: "GET",
    path: "/dashboard",
    access: { kind: "workspace", resource: "workspace", write: false },
    handler: async ({ ctx, request }) => {
      const date = new URL(request.url).searchParams.get("date") ?? undefined
      return getDashboardSummary(ctx, date)
    },
  },
  {
    method: "GET",
    path: "/transactions",
    access: { kind: "workspace", resource: "transaction", write: false },
    handler: async ({ ctx, request }) => {
      const params = new URL(request.url).searchParams
      const limitParam = params.get("limit")
      const limit = limitParam ? Number(limitParam) : undefined
      const rawType = params.get("type")
      const type =
        rawType === "EXPENSE" ||
        rawType === "INCOME" ||
        rawType === "TRANSFER" ||
        rawType === "ADJUSTMENT"
          ? rawType
          : undefined
      const result = await queryTransactions(ctx, {
        limit: Number.isFinite(limit) ? limit : undefined,
        cursor: params.get("cursor"),
        search: params.get("search"),
        accountId: params.get("accountId"),
        categoryId: params.get("categoryId"),
        tagId: params.get("tagId"),
        type,
        dateFrom: params.get("dateFrom"),
        dateTo: params.get("dateTo"),
      })
      return {
        transactions: result.items,
        nextCursor: result.nextCursor,
        hasMore: result.hasMore,
      }
    },
  },
  {
    method: "POST",
    path: "/transfers",
    access: { kind: "workspace", resource: "transaction", write: true },
    status: 201,
    body: z.object({
      fromAccountId: z.string().min(1),
      toAccountId: z.string().min(1),
      amount: positiveAmount,
      toAmount: positiveAmount.optional(),
      date: calendarDate,
      note: z.string().trim().max(500).nullable().optional(),
      status: transactionStatus.optional(),
    }),
    foreignBody: (fixtures) => ({
      fromAccountId: fixtures.accountId,
      toAccountId: `${fixtures.accountId}-other`,
      amount: 100,
      date: "2026-12-31",
    }),
    handler: async ({ ctx, body }) => {
      const input = body as {
        fromAccountId: string
        toAccountId: string
        amount: bigint
        toAmount?: bigint
        date: string
        note?: string | null
        status?: "PENDING" | "POSTED"
      }
      return createTransfer(ctx, input)
    },
  },
  {
    method: "POST",
    path: "/transactions/bulk",
    access: { kind: "workspace", resource: "transaction", write: true },
    body: z.object({
      ids: z.array(z.string().min(1)).min(1),
      accountId: z.string().min(1).optional(),
      categoryId: z.string().min(1).optional(),
      status: transactionStatus.optional(),
      delete: z.boolean().optional(),
    }),
    handler: async ({ ctx, body }) => {
      const input = body as {
        ids: string[]
        accountId?: string
        categoryId?: string
        status?: "PENDING" | "POSTED"
        delete?: boolean
      }
      return bulkUpdateTransactions(ctx, input)
    },
  },
  {
    method: "POST",
    path: "/transactions",
    access: { kind: "workspace", resource: "transaction", write: true },
    status: 201,
    body: z.object({
      accountId: z.string().min(1),
      type: transactionType,
      amount: positiveAmount,
      currency: currency.optional(),
      homeAmount: amount.optional(),
      date: calendarDate,
      payeeId: z.string().min(1).nullable().optional(),
      note: z.string().trim().max(500).nullable().optional(),
      status: transactionStatus.optional(),
      splits: z
        .array(
          z.object({
            categoryId: z.string().min(1),
            amount: positiveAmount,
          })
        )
        .optional(),
    }),
    foreignBody: (fixtures) => ({
      accountId: fixtures.accountId,
      type: "EXPENSE",
      amount: 100,
      date: "2026-12-31",
      splits: [{ categoryId: fixtures.categoryId, amount: 100 }],
    }),
    handler: async ({ ctx, body }) => {
      const input = body as {
        accountId: string
        type: "EXPENSE" | "INCOME" | "TRANSFER" | "ADJUSTMENT"
        amount: bigint
        currency?: string
        homeAmount?: bigint
        date: string
        payeeId?: string | null
        note?: string | null
        status?: "PENDING" | "POSTED"
        splits?: { categoryId: string; amount: bigint }[]
      }
      return { transaction: await createTransaction(ctx, input) }
    },
  },
  {
    method: "GET",
    path: "/transactions/:id",
    access: { kind: "workspace", resource: "transaction", write: false },
    handler: async ({ ctx, params }) =>
      getTransaction(ctx, params.id ?? ""),
  },
  {
    method: "PATCH",
    path: "/transactions/:id",
    access: { kind: "workspace", resource: "transaction", write: true },
    probeBody: { note: "Taken by another workspace" },
    body: z.object({
      note: z.string().trim().max(500).nullable().optional(),
      payeeId: z.string().min(1).nullable().optional(),
      status: transactionStatus.optional(),
    }),
    handler: async ({ ctx, params, body }) => {
      const input = body as {
        note?: string | null
        payeeId?: string | null
        status?: "PENDING" | "POSTED"
      }
      return {
        transaction: await updateTransaction(ctx, params.id ?? "", input),
      }
    },
  },
  {
    method: "DELETE",
    path: "/transactions/:id",
    access: { kind: "workspace", resource: "transaction", write: true },
    handler: async ({ ctx, params }) =>
      deleteTransaction(ctx, params.id ?? ""),
  },
  {
    method: "POST",
    path: "/transactions/:id/restore",
    access: { kind: "workspace", resource: "transaction", write: true },
    handler: async ({ ctx, params }) =>
      ({ transaction: await restoreTransaction(ctx, params.id ?? "") }),
  },
  {
    method: "POST",
    path: "/transactions/:id/duplicate",
    access: { kind: "workspace", resource: "transaction", write: true },
    status: 201,
    body: z.object({ date: calendarDate.optional() }).optional(),
    probeBody: { date: "2026-12-31" },
    handler: async ({ ctx, params, body }) => {
      const input = body as { date?: string } | undefined
      return {
        transaction: await duplicateTransaction(ctx, params.id ?? "", input?.date),
      }
    },
  },
]
