import { getAuth } from "./auth"
import { getDb } from "./db"
import { ForbiddenError } from "./errors"

export type MemberRole = "OWNER" | "EDITOR" | "VIEWER"

export const ACTIVE_WORKSPACE_COOKIE = "budgex_workspace"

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
    isDemo: boolean
    onboardingCompletedAt: Date | null
  }
}

function readCookie(headers: Headers, name: string): string | null {
  const raw = headers.get("cookie")
  if (!raw) return null
  for (const part of raw.split(";")) {
    const [key, ...rest] = part.trim().split("=")
    if (key === name) {
      const value = rest.join("=")
      if (!value) return null
      try {
        return decodeURIComponent(value)
      } catch {
        return value
      }
    }
  }
  return null
}

/** Builds the context only from a real membership; an id alone never grants access. */
export async function getServiceContextForUser(
  userId: string
): Promise<ServiceContext | null> {
  const members = await getDb().member.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      workspaceId: true,
      role: true,
      workspace: { select: { isDemo: true } },
    },
  })
  const member = members.find((row) => !row.workspace.isDemo) ?? members[0]
  if (!member) return null
  return { userId, workspaceId: member.workspaceId, role: member.role }
}

export async function getActiveContext(
  headers: Headers
): Promise<ActiveContext | null> {
  const session = await getAuth().api.getSession({ headers })
  if (!session) return null

  const memberships = await getDb().member.findMany({
    where: { userId: session.user.id },
    orderBy: { createdAt: "asc" },
    include: { workspace: true },
  })
  const requestedId = readCookie(headers, ACTIVE_WORKSPACE_COOKIE)
  const member =
    (requestedId
      ? memberships.find((row) => row.workspaceId === requestedId)
      : undefined) ??
    memberships.find((row) => !row.workspace.isDemo) ??
    memberships[0]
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
      isDemo: member.workspace.isDemo,
      onboardingCompletedAt: member.workspace.onboardingCompletedAt,
    },
  }
}

export function assertCanWrite(ctx: ServiceContext): void {
  if (ctx.role === "VIEWER") {
    throw new ForbiddenError("Viewers cannot change workspace records.")
  }
}
