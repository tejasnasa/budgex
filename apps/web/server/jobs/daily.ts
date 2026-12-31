import { getDb } from "@/server/db"
import { captureNetWorthSnapshot } from "@/server/services/fx"
import { createNotificationIfNew } from "@/server/services/notifications"

export interface DailyJobResult {
  date: string
  workspacesProcessed: number
  snapshotsCreated: number
  notificationsCreated: number
  expiredKeysDeleted: number
  errors: Array<{ workspaceId: string; message: string }>
}

export async function runDailyJob(dateIso?: string): Promise<DailyJobResult> {
  const today = dateIso ?? new Date().toISOString().slice(0, 10)
  const workspaces = await getDb().workspace.findMany({
    select: { id: true, name: true },
  })

  let snapshotsCreated = 0
  let notificationsCreated = 0
  const errors: Array<{ workspaceId: string; message: string }> = []

  for (const ws of workspaces) {
    try {
      const owner = await getDb().member.findFirst({
        where: { workspaceId: ws.id, role: "OWNER" },
        select: { userId: true },
      })
      if (!owner) continue

      const ctx = {
        userId: owner.userId,
        workspaceId: ws.id,
        role: "OWNER" as const,
      }
      await captureNetWorthSnapshot(ctx, today)
      snapshotsCreated += 1

      const dueCount = await getDb().recurringOccurrence.count({
        where: {
          rule: { workspaceId: ws.id, active: true },
          status: "DUE",
        },
      })
      if (dueCount > 0) {
        const created = await createNotificationIfNew({
          workspaceId: ws.id,
          userId: owner.userId,
          kind: "BILL_DUE",
          title: `${dueCount} bill${dueCount === 1 ? "" : "s"} due`,
          body: `You have ${dueCount} recurring bill${dueCount === 1 ? "" : "s"} waiting to be marked paid.`,
          link: "/bills",
          dedupeKey: `bill-due:${ws.id}:${today}`,
        })
        if (created) notificationsCreated += 1
      }
    } catch (err) {
      errors.push({
        workspaceId: ws.id,
        message: err instanceof Error ? err.message : "Unknown error",
      })
    }
  }

  const deleted = await getDb().idempotencyKey.deleteMany({
    where: { expiresAt: { lt: new Date() } },
  })

  return {
    date: today,
    workspacesProcessed: workspaces.length,
    snapshotsCreated,
    notificationsCreated,
    expiredKeysDeleted: deleted.count,
    errors,
  }
}
