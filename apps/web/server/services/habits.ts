import { formatCalendarDate } from "@budgex/core"
import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"

export interface HabitSummary {
  enabled: boolean
  loggingStreakDays: number
  noSpendDaysLast30: number
}

export async function getHabitSummary(
  ctx: ServiceContext,
  todayIso = new Date().toISOString().slice(0, 10)
): Promise<HabitSummary> {
  const ws = await getDb().workspace.findUnique({
    where: { id: ctx.workspaceId },
    select: { habitsEnabled: true },
  })
  if (!ws?.habitsEnabled) {
    return { enabled: false, loggingStreakDays: 0, noSpendDaysLast30: 0 }
  }

  const start = new Date(`${todayIso}T00:00:00.000Z`)
  start.setUTCDate(start.getUTCDate() - 29)

  const rows = await getDb().transaction.findMany({
    where: {
      workspaceId: ctx.workspaceId,
      deletedAt: null,
      date: { gte: start },
    },
    select: { date: true, type: true },
  })

  const loggedDates = new Set(rows.map((r) => formatCalendarDate(r.date)))
  const spendDates = new Set(
    rows
      .filter((r) => r.type === "EXPENSE")
      .map((r) => formatCalendarDate(r.date))
  )

  let streak = 0
  const cursor = new Date(`${todayIso}T00:00:00.000Z`)
  for (let i = 0; i < 30; i += 1) {
    const iso = cursor.toISOString().slice(0, 10)
    if (loggedDates.has(iso)) {
      streak += 1
      cursor.setUTCDate(cursor.getUTCDate() - 1)
    } else {
      break
    }
  }

  return {
    enabled: true,
    loggingStreakDays: streak,
    noSpendDaysLast30: Math.max(0, 30 - spendDates.size),
  }
}
