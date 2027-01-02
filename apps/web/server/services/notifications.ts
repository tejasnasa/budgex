import { z } from "zod"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"

export const notificationPrefSchema = z.object({
  inAppEnabled: z.boolean(),
  emailEnabled: z.boolean(),
  pushEnabled: z.boolean(),
  dailyNudge: z.boolean(),
  billReminders: z.boolean(),
  budgetAlerts: z.boolean(),
  quietStartHour: z.number().int().min(0).max(23),
  quietEndHour: z.number().int().min(0).max(23),
})

export function isWithinQuietHours(
  hour: number,
  quietStartHour: number,
  quietEndHour: number
): boolean {
  if (quietStartHour === quietEndHour) return false
  if (quietStartHour < quietEndHour) {
    return hour >= quietStartHour && hour < quietEndHour
  }
  // Wraps midnight (e.g. 22 -> 7)
  return hour >= quietStartHour || hour < quietEndHour
}

export async function listNotifications(ctx: ServiceContext, limit = 30) {
  const rows = await getDb().notification.findMany({
    where: { userId: ctx.userId, workspaceId: ctx.workspaceId },
    orderBy: { createdAt: "desc" },
    take: limit,
  })
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    link: row.link,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }))
}

export async function markNotificationRead(
  ctx: ServiceContext,
  notificationId: string
) {
  await getDb().notification.updateMany({
    where: {
      id: notificationId,
      userId: ctx.userId,
      workspaceId: ctx.workspaceId,
    },
    data: { readAt: new Date() },
  })
  return { ok: true }
}

export async function getNotificationPreferences(ctx: ServiceContext) {
  const row = await getDb().notificationPreference.findUnique({
    where: { userId: ctx.userId },
  })
  return (
    row ?? {
      inAppEnabled: true,
      emailEnabled: false,
      pushEnabled: false,
      dailyNudge: true,
      billReminders: true,
      budgetAlerts: true,
      quietStartHour: 22,
      quietEndHour: 7,
    }
  )
}

export async function updateNotificationPreferences(
  ctx: ServiceContext,
  raw: z.input<typeof notificationPrefSchema>
) {
  const data = notificationPrefSchema.parse(raw)
  return await getDb().notificationPreference.upsert({
    where: { userId: ctx.userId },
    create: { userId: ctx.userId, ...data },
    update: data,
  })
}

export async function createNotificationIfNew(input: {
  workspaceId: string
  userId: string
  kind: string
  title: string
  body: string
  link?: string
  dedupeKey: string
}) {
  try {
    return await getDb().notification.create({
      data: {
        workspaceId: input.workspaceId,
        userId: input.userId,
        kind: input.kind,
        title: input.title,
        body: input.body,
        link: input.link,
        dedupeKey: input.dedupeKey,
      },
    })
  } catch {
    // Unique constraint on (userId, dedupeKey) makes this idempotent.
    return null
  }
}
