import { getAuth } from "./auth"
import { getDb } from "./db"
import { ForbiddenError } from "./errors"

export type MemberRole = "OWNER" | "EDITOR" | "VIEWER"

export interface ServiceContext {
  userId: string
  workspaceId: string
  role: MemberRole
}

export interface SessionUser {
  id: string
  name: string
  email: string
  emailVerified: boolean
  image?: string | null
}

export interface ActiveContext {
  ctx: ServiceContext
  user: SessionUser
  sessionId: string
  workspace: {
    id: string
    name: string
    homeCurrency: string
    timezone: string
    monthStartDay: number
  }
}

/** Builds the context only from a real membership; an id alone never grants access. */
export async function getServiceContextForUser(
  userId: string
): Promise<ServiceContext | null> {
  const member = await getDb().member.findFirst({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { workspaceId: true, role: true },
  })
  if (!member) return null
  return { userId, workspaceId: member.workspaceId, role: member.role }
}

export async function getActiveContext(
  headers: Headers
): Promise<ActiveContext | null> {
  const session = await getAuth().api.getSession({ headers })
  if (!session) return null

  const member = await getDb().member.findFirst({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
    include: { workspace: true },
  })
  if (!member) return null

  return {
    ctx: {
      userId: session.user.id,
      workspaceId: member.workspaceId,
      role: member.role,
    },
    user: {
      id: session.user.id,
      name: session.user.name,
      email: session.user.email,
      emailVerified: session.user.emailVerified,
      image: session.user.image,
    },
    sessionId: session.session.id,
    workspace: {
      id: member.workspace.id,
      name: member.workspace.name,
      homeCurrency: member.workspace.homeCurrency,
      timezone: member.workspace.timezone,
      monthStartDay: member.workspace.monthStartDay,
    },
  }
}

export function assertCanWrite(ctx: ServiceContext): void {
  if (ctx.role === "VIEWER") {
    throw new ForbiddenError("Viewers cannot change workspace records.")
  }
}
