import type { Prisma } from "@/generated/prisma/client"
import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { ConflictError, NotFoundError, ValidationError } from "@/server/errors"

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  )
}

export async function listPayees(ctx: ServiceContext) {
  return getDb().payee.findMany({
    where: { workspaceId: ctx.workspaceId },
    orderBy: { name: "asc" },
  })
}

export async function ensurePayee(ctx: ServiceContext, name: string) {
  assertCanWrite(ctx)
  const trimmed = name.trim()
  if (!trimmed) {
    throw new ValidationError({ name: "Enter a payee name." })
  }
  const existing = await getDb().payee.findFirst({
    where: { workspaceId: ctx.workspaceId, name: trimmed },
  })
  if (existing) return existing
  return getDb().payee.create({
    data: { workspaceId: ctx.workspaceId, name: trimmed },
  })
}

export async function listTags(ctx: ServiceContext) {
  return getDb().tag.findMany({
    where: { workspaceId: ctx.workspaceId },
    orderBy: { name: "asc" },
  })
}

export async function ensureTag(ctx: ServiceContext, name: string) {
  assertCanWrite(ctx)
  const trimmed = name.trim()
  if (!trimmed) {
    throw new ValidationError({ name: "Enter a tag name." })
  }
  const existing = await getDb().tag.findFirst({
    where: { workspaceId: ctx.workspaceId, name: trimmed },
  })
  if (existing) return existing
  return getDb().tag.create({
    data: { workspaceId: ctx.workspaceId, name: trimmed },
  })
}

export async function listSavedViews(ctx: ServiceContext) {
  return getDb().savedView.findMany({
    where: { workspaceId: ctx.workspaceId },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  })
}

export async function createSavedView(
  ctx: ServiceContext,
  input: { name: string; filters: Prisma.InputJsonValue }
) {
  assertCanWrite(ctx)
  const name = input.name.trim()
  if (!name) {
    throw new ValidationError({ name: "Enter a name for this view." })
  }
  try {
    return await getDb().savedView.create({
      data: {
        workspaceId: ctx.workspaceId,
        name,
        filters: input.filters,
      },
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError("A saved view with that name already exists.", {
        name: "Use a different name.",
      })
    }
    throw error
  }
}

export async function deleteSavedView(ctx: ServiceContext, id: string) {
  assertCanWrite(ctx)
  const result = await getDb().savedView.deleteMany({
    where: { id, workspaceId: ctx.workspaceId },
  })
  if (result.count === 0) throw new NotFoundError("Saved view not found.")
  return { id, deleted: true }
}
