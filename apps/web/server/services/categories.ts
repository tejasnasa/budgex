import type { CategoryKind } from "@/generated/prisma/client"
import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors"

export interface CreateCategoryInput {
  name: string
  kind: CategoryKind
  groupId?: string | null
  icon?: string | null
  color?: string | null
}

export interface UpdateCategoryInput {
  name?: string
  kind?: CategoryKind
  groupId?: string | null
  icon?: string | null
  color?: string | null
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  )
}

async function assertGroupInWorkspace(
  ctx: ServiceContext,
  groupId: string | null | undefined
) {
  if (!groupId) return
  const group = await getDb().categoryGroup.findFirst({
    where: { id: groupId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!group) throw new NotFoundError("Category group not found.")
}

export async function listCategoryGroups(ctx: ServiceContext) {
  return getDb().categoryGroup.findMany({
    where: { workspaceId: ctx.workspaceId },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  })
}

export async function createCategoryGroup(ctx: ServiceContext, name: string) {
  assertCanWrite(ctx)
  const trimmed = name.trim()
  if (!trimmed) {
    throw new ValidationError({ name: "Enter a group name." })
  }
  try {
    return await getDb().categoryGroup.create({
      data: {
        workspaceId: ctx.workspaceId,
        name: trimmed,
      },
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("A group with that name already exists.", {
        name: "Use a different group name.",
      })
    }
    throw error
  }
}

export async function listCategories(
  ctx: ServiceContext,
  options: { includeArchived?: boolean } = {}
) {
  return getDb().category.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      ...(options.includeArchived ? {} : { archivedAt: null }),
    },
    include: { group: true },
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  })
}

export async function getCategory(ctx: ServiceContext, categoryId: string) {
  const category = await getDb().category.findFirst({
    where: { id: categoryId, workspaceId: ctx.workspaceId },
  })
  if (!category) throw new NotFoundError("Category not found.")
  return category
}

export async function createCategory(
  ctx: ServiceContext,
  input: CreateCategoryInput
) {
  assertCanWrite(ctx)
  await assertGroupInWorkspace(ctx, input.groupId)

  try {
    return await getDb().category.create({
      data: {
        workspaceId: ctx.workspaceId,
        name: input.name,
        kind: input.kind,
        groupId: input.groupId ?? null,
        icon: input.icon ?? null,
        color: input.color ?? null,
      },
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("A category with that name already exists.", {
        name: "Use a different category name.",
      })
    }
    throw error
  }
}

export async function updateCategory(
  ctx: ServiceContext,
  categoryId: string,
  input: UpdateCategoryInput
) {
  assertCanWrite(ctx)
  if (input.groupId !== undefined) {
    await assertGroupInWorkspace(ctx, input.groupId)
  }
  try {
    const result = await getDb().category.updateMany({
      where: { id: categoryId, workspaceId: ctx.workspaceId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.kind !== undefined ? { kind: input.kind } : {}),
        ...(input.groupId !== undefined ? { groupId: input.groupId } : {}),
        ...(input.icon !== undefined ? { icon: input.icon } : {}),
        ...(input.color !== undefined ? { color: input.color } : {}),
      },
    })
    if (result.count === 0) throw new NotFoundError("Category not found.")
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("A category with that name already exists.", {
        name: "Use a different category name.",
      })
    }
    throw error
  }
  return getCategory(ctx, categoryId)
}

export async function archiveCategory(ctx: ServiceContext, categoryId: string) {
  assertCanWrite(ctx)
  const result = await getDb().category.updateMany({
    where: { id: categoryId, workspaceId: ctx.workspaceId, archivedAt: null },
    data: { archivedAt: new Date() },
  })
  if (result.count === 0) throw new NotFoundError("Category not found.")
  return { id: categoryId, archived: true }
}

export async function unarchiveCategory(
  ctx: ServiceContext,
  categoryId: string
) {
  assertCanWrite(ctx)
  const result = await getDb().category.updateMany({
    where: {
      id: categoryId,
      workspaceId: ctx.workspaceId,
      archivedAt: { not: null },
    },
    data: { archivedAt: null },
  })
  if (result.count === 0) throw new NotFoundError("Category not found.")
  return getCategory(ctx, categoryId)
}

export async function mergeCategories(
  ctx: ServiceContext,
  sourceCategoryId: string,
  targetCategoryId: string
) {
  assertCanWrite(ctx)
  if (sourceCategoryId === targetCategoryId) {
    throw new ValidationError({
      targetCategoryId: "Choose a different category to merge into.",
    })
  }

  return getDb().$transaction(async (tx) => {
    const [source, target] = await Promise.all([
      tx.category.findFirst({
        where: { id: sourceCategoryId, workspaceId: ctx.workspaceId },
      }),
      tx.category.findFirst({
        where: { id: targetCategoryId, workspaceId: ctx.workspaceId },
      }),
    ])
    if (!source || !target) {
      throw new NotFoundError("Category not found.")
    }
    if (source.kind !== target.kind) {
      throw new ValidationError({
        targetCategoryId: `Merge ${source.kind.toLowerCase()} categories into another ${source.kind.toLowerCase()} category.`,
      })
    }

    const updatedSplits = await tx.transactionSplit.updateMany({
      where: {
        categoryId: source.id,
        transaction: { workspaceId: ctx.workspaceId },
      },
      data: { categoryId: target.id },
    })

    await tx.category.update({
      where: { id: source.id },
      data: { archivedAt: new Date() },
    })

    return {
      sourceCategoryId: source.id,
      targetCategoryId: target.id,
      movedSplits: updatedSplits.count,
    }
  })
}
