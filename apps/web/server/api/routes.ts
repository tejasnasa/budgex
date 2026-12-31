import { z } from "zod"

import type { ServiceContext } from "@/server/context"
import {
  archiveAccount,
  createAccount,
  getAccount,
  listAccounts,
  updateAccount,
} from "@/server/services/accounts"
import {
  archiveCategory,
  createCategory,
  getCategory,
  listCategories,
  updateCategory,
} from "@/server/services/categories"
import {
  getProfile,
  listSessions,
  revokeSession,
  updateProfile,
} from "@/server/services/profile"
import {
  createTransaction,
  deleteTransaction,
  getTransaction,
  listTransactions,
  updateTransaction,
} from "@/server/services/transactions"
import { getWorkspace, updateWorkspace } from "@/server/services/workspaces"

export type ApiMethod = "GET" | "POST" | "PATCH" | "DELETE"

export type ApiResource = "account" | "category" | "transaction" | "session"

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
    handler: async ({ ctx }) => ({ accounts: await listAccounts(ctx) }),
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
    handler: async ({ ctx, params }) => getAccount(ctx, params.id ?? ""),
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
    handler: async ({ ctx }) => ({ categories: await listCategories(ctx) }),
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
    method: "GET",
    path: "/transactions",
    access: { kind: "workspace", resource: "transaction", write: false },
    handler: async ({ ctx, request }) => {
      const limitParam = new URL(request.url).searchParams.get("limit")
      const limit = limitParam ? Number(limitParam) : undefined
      return {
        transactions: await listTransactions(ctx, {
          limit: Number.isFinite(limit) ? limit : undefined,
        }),
      }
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
]
