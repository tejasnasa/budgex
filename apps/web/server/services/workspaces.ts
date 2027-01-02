import type { Prisma } from "@/generated/prisma/client"
import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ForbiddenError } from "@/server/errors"

export const STARTER_CATEGORY_GROUPS = [
  {
    name: "Essentials",
    categories: [
      { name: "Food", kind: "EXPENSE", icon: "food", color: "1" },
      { name: "Groceries", kind: "EXPENSE", icon: "shopping", color: "2" },
      { name: "Transport", kind: "EXPENSE", icon: "transport", color: "3" },
      { name: "Rent", kind: "EXPENSE", icon: "rent", color: "4" },
      { name: "Bills", kind: "EXPENSE", icon: "bills", color: "5" },
      { name: "Health", kind: "EXPENSE", icon: "health", color: "6" },
    ],
  },
  {
    name: "Lifestyle",
    categories: [
      { name: "Shopping", kind: "EXPENSE", icon: "shopping", color: "7" },
      {
        name: "Entertainment",
        kind: "EXPENSE",
        icon: "entertainment",
        color: "8",
      },
      { name: "Education", kind: "EXPENSE", icon: "education", color: "9" },
      { name: "Travel", kind: "EXPENSE", icon: "travel", color: "10" },
      { name: "Gifts", kind: "EXPENSE", icon: "gifts", color: "11" },
      { name: "Other", kind: "EXPENSE", icon: "other", color: "12" },
    ],
  },
  {
    name: "Income",
    categories: [
      { name: "Salary", kind: "INCOME", icon: "salary", color: "2" },
      { name: "Other income", kind: "INCOME", icon: "other", color: "1" },
    ],
  },
] as const

export async function createStarterWorkspace(
  tx: Prisma.TransactionClient,
  input: {
    userId: string
    name: string
    isDemo?: boolean
    onboardingCompletedAt?: Date | null
  }
) {
  const displayName = input.name.trim()
  const workspace = await tx.workspace.create({
    data: {
      name: displayName || "Personal ledger",
      homeCurrency: "INR",
      timezone: "Asia/Kolkata",
      monthStartDay: 1,
      isDemo: input.isDemo ?? false,
      onboardingCompletedAt: input.onboardingCompletedAt ?? null,
      members: {
        create: { userId: input.userId, role: "OWNER" },
      },
      financialAccounts: {
        create: {
          name: "Cash",
          type: "CASH",
          currency: "INR",
          openingBalance: BigInt(0),
        },
      },
    },
  })

  for (const [groupIndex, group] of STARTER_CATEGORY_GROUPS.entries()) {
    const createdGroup = await tx.categoryGroup.create({
      data: {
        workspaceId: workspace.id,
        name: group.name,
        sortOrder: groupIndex,
      },
    })
    await tx.category.createMany({
      data: group.categories.map((category, categoryIndex) => ({
        workspaceId: workspace.id,
        groupId: createdGroup.id,
        name: category.name,
        kind: category.kind,
        icon: category.icon,
        color: category.color,
        sortOrder: categoryIndex,
      })),
    })
  }

  return workspace
}

export async function provisionPersonalWorkspace(
  tx: Prisma.TransactionClient,
  user: { id: string; name: string }
) {
  const existing = await tx.member.findFirst({
    where: { userId: user.id, workspace: { isDemo: false } },
    include: { workspace: true },
    orderBy: { createdAt: "asc" },
  })
  if (existing) return existing.workspace

  const displayName = user.name.trim()
  return createStarterWorkspace(tx, {
    userId: user.id,
    name: displayName ? `${displayName}'s ledger` : "Personal ledger",
  })
}

/**
 * Removes workspaces after clearing records whose foreign keys restrict
 * deletion of accounts or categories.
 */
export async function deleteWorkspacesByIds(
  tx: Prisma.TransactionClient,
  workspaceIds: string[]
): Promise<void> {
  if (workspaceIds.length === 0) return
  const where = { workspaceId: { in: workspaceIds } }
  await tx.transaction.deleteMany({ where })
  await tx.recurringRule.deleteMany({ where })
  await tx.goal.deleteMany({ where })
  await tx.workspace.deleteMany({ where: { id: { in: workspaceIds } } })
}

export interface WorkspaceListItem {
  id: string
  name: string
  isDemo: boolean
  role: "OWNER" | "EDITOR" | "VIEWER"
}

export async function listUserWorkspaces(
  userId: string
): Promise<WorkspaceListItem[]> {
  const rows = await getDb().member.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      workspace: { select: { id: true, name: true, isDemo: true } },
    },
  })
  return rows
    .map((row) => ({
      id: row.workspace.id,
      name: row.workspace.name,
      isDemo: row.workspace.isDemo,
      role: row.role,
    }))
    .sort((a, b) => Number(a.isDemo) - Number(b.isDemo))
}

export async function getWorkspace(ctx: ServiceContext) {
  const workspace = await getWorkspaceById(ctx)
  return workspace
}

async function getWorkspaceById(ctx: ServiceContext) {
  const workspace = await getDb().workspace.findFirst({
    where: {
      id: ctx.workspaceId,
      members: { some: { userId: ctx.userId, workspaceId: ctx.workspaceId } },
    },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")
  return workspace
}

export interface UpdateWorkspaceInput {
  name?: string
  homeCurrency?: string
  timezone?: string
  monthStartDay?: number
}

export async function updateWorkspace(
  ctx: ServiceContext,
  input: UpdateWorkspaceInput
) {
  if (ctx.role !== "OWNER") {
    throw new ForbiddenError(
      "Only the workspace owner can change these settings."
    )
  }

  const data: Prisma.WorkspaceUpdateManyMutationInput = {}
  if (input.name !== undefined) data.name = input.name
  if (input.homeCurrency !== undefined) data.homeCurrency = input.homeCurrency
  if (input.timezone !== undefined) data.timezone = input.timezone
  if (input.monthStartDay !== undefined)
    data.monthStartDay = input.monthStartDay

  const result = await getDb().workspace.updateMany({
    where: {
      id: ctx.workspaceId,
      members: { some: { userId: ctx.userId, workspaceId: ctx.workspaceId } },
    },
    data,
  })
  if (result.count === 0) throw new NotFoundError("Workspace not found.")
  return getWorkspace(ctx)
}
