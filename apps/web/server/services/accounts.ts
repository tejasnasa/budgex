import type { FinancialAccountType } from "@/generated/prisma/client"
import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { ConflictError, NotFoundError } from "@/server/errors"

export interface CreateAccountInput {
  name: string
  type: FinancialAccountType
  currency?: string
  openingBalance?: bigint
}

export interface UpdateAccountInput {
  name?: string
  type?: FinancialAccountType
  currency?: string
  openingBalance?: bigint
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  )
}

export async function listAccounts(ctx: ServiceContext) {
  return getDb().financialAccount.findMany({
    where: { workspaceId: ctx.workspaceId, archivedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  })
}

export async function getAccount(ctx: ServiceContext, accountId: string) {
  const account = await getDb().financialAccount.findFirst({
    where: { id: accountId, workspaceId: ctx.workspaceId },
  })
  if (!account) throw new NotFoundError("Account not found.")
  return account
}

export async function createAccount(
  ctx: ServiceContext,
  input: CreateAccountInput
) {
  assertCanWrite(ctx)
  const workspace = await getDb().workspace.findFirst({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")

  try {
    return await getDb().financialAccount.create({
      data: {
        workspaceId: ctx.workspaceId,
        name: input.name,
        type: input.type,
        currency: (input.currency ?? workspace.homeCurrency).toUpperCase(),
        openingBalance: input.openingBalance ?? BigInt(0),
      },
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("An account with that name already exists.", {
        name: "Use a different account name.",
      })
    }
    throw error
  }
}

export async function updateAccount(
  ctx: ServiceContext,
  accountId: string,
  input: UpdateAccountInput
) {
  assertCanWrite(ctx)
  try {
    const result = await getDb().financialAccount.updateMany({
      where: { id: accountId, workspaceId: ctx.workspaceId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.type !== undefined ? { type: input.type } : {}),
        ...(input.currency !== undefined
          ? { currency: input.currency.toUpperCase() }
          : {}),
        ...(input.openingBalance !== undefined
          ? { openingBalance: input.openingBalance }
          : {}),
      },
    })
    if (result.count === 0) throw new NotFoundError("Account not found.")
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("An account with that name already exists.", {
        name: "Use a different account name.",
      })
    }
    throw error
  }
  return getAccount(ctx, accountId)
}

export async function archiveAccount(ctx: ServiceContext, accountId: string) {
  assertCanWrite(ctx)
  const result = await getDb().financialAccount.updateMany({
    where: { id: accountId, workspaceId: ctx.workspaceId, archivedAt: null },
    data: { archivedAt: new Date() },
  })
  if (result.count === 0) throw new NotFoundError("Account not found.")
  return { id: accountId, archived: true }
}
