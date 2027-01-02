"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { ACTIVE_WORKSPACE_COOKIE, type ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { requireActiveContext } from "@/server/page-auth"
import { deleteDemoWorkspace, startDemoWorkspace } from "@/server/services/demo"

async function setActiveWorkspaceCookie(workspaceId: string) {
  const store = await cookies()
  const secure = process.env.BETTER_AUTH_URL
    ? process.env.BETTER_AUTH_URL.startsWith("https://")
    : process.env.NODE_ENV === "production"
  store.set(ACTIVE_WORKSPACE_COOKIE, workspaceId, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  })
}

export async function switchWorkspaceAction(workspaceId: string) {
  const active = await requireActiveContext()
  const membership = await getDb().member.findUnique({
    where: {
      workspaceId_userId: { workspaceId, userId: active.ctx.userId },
    },
    select: { workspaceId: true },
  })
  if (!membership) {
    return {
      ok: false as const,
      error: "You do not have access to that workspace.",
    }
  }
  await setActiveWorkspaceCookie(membership.workspaceId)
  revalidatePath("/", "layout")
  return { ok: true as const }
}

export async function startDemoWorkspaceAction() {
  const active = await requireActiveContext()
  const result = await startDemoWorkspace(active.ctx)
  await setActiveWorkspaceCookie(result.workspaceId)
  revalidatePath("/", "layout")
  redirect("/dashboard")
}

export async function deleteDemoWorkspaceAction() {
  const active = await requireActiveContext()
  const result = await deleteDemoWorkspace(active.ctx)
  if (result.fallbackWorkspaceId) {
    await setActiveWorkspaceCookie(result.fallbackWorkspaceId)
  } else {
    const store = await cookies()
    store.delete(ACTIVE_WORKSPACE_COOKIE)
  }
  revalidatePath("/", "layout")
  redirect("/dashboard")
}

export async function switchWorkspaceForUser(
  ctx: ServiceContext,
  workspaceId: string
) {
  const membership = await getDb().member.findUnique({
    where: { workspaceId_userId: { workspaceId, userId: ctx.userId } },
    select: { workspaceId: true },
  })
  if (!membership) return false
  await setActiveWorkspaceCookie(workspaceId)
  return true
}
