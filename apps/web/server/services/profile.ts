import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError } from "@/server/errors"

export async function getProfile(ctx: ServiceContext) {
  const user = await getDb().user.findUnique({
    where: { id: ctx.userId },
    select: {
      id: true,
      name: true,
      email: true,
      emailVerified: true,
      image: true,
      createdAt: true,
      updatedAt: true,
    },
  })
  if (!user) throw new NotFoundError("Profile not found.")
  return user
}

export async function updateProfile(
  ctx: ServiceContext,
  input: { name: string }
) {
  const result = await getDb().user.updateMany({
    where: { id: ctx.userId },
    data: { name: input.name },
  })
  if (result.count === 0) throw new NotFoundError("Profile not found.")
  return getProfile(ctx)
}

export async function listSessions(ctx: ServiceContext) {
  return getDb().session.findMany({
    where: { userId: ctx.userId, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      ipAddress: true,
      userAgent: true,
      createdAt: true,
      expiresAt: true,
      updatedAt: true,
    },
  })
}

export async function revokeSession(ctx: ServiceContext, sessionId: string) {
  const result = await getDb().session.deleteMany({
    where: { id: sessionId, userId: ctx.userId },
  })
  if (result.count === 0) throw new NotFoundError("Session not found.")
  return { id: sessionId, revoked: true }
}
