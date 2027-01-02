import {
  calculateGoalProgress,
  formatCalendarDate,
  todayInTimezone,
} from "@budgex/core"

import type { ServiceContext } from "@/server/context"
import { assertCanWrite } from "@/server/context"
import { getDb } from "@/server/db"
import { NotFoundError, ValidationError } from "@/server/errors"
import { parseCalendarDate } from "./transactions"

export type GoalStatusValue = "ACTIVE" | "PAUSED" | "COMPLETED"

async function workspaceToday(ctx: ServiceContext): Promise<{
  homeCurrency: string
  today: string
}> {
  const workspace = await getDb().workspace.findFirst({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true, timezone: true },
  })
  if (!workspace) throw new NotFoundError("Workspace not found.")
  return {
    homeCurrency: workspace.homeCurrency,
    today: todayInTimezone(workspace.timezone),
  }
}

export async function listGoals(ctx: ServiceContext, referenceDate?: string) {
  const { homeCurrency, today } = await workspaceToday(ctx)
  const effectiveToday = referenceDate ?? today

  const goals = await getDb().goal.findMany({
    where: { workspaceId: ctx.workspaceId },
    include: {
      contributions: {
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
  })

  return goals.map((goal) => {
    const contributedAmount = goal.contributions.reduce(
      (sum, c) => sum + c.amount,
      BigInt(0)
    )
    const progress = calculateGoalProgress({
      targetAmount: goal.targetAmount,
      contributedAmount,
      deadline: goal.deadline ? formatCalendarDate(goal.deadline) : null,
      today: effectiveToday,
      recentContributions: goal.contributions.map((c) => ({
        date: formatCalendarDate(c.date),
        amount: c.amount,
      })),
    })

    return {
      id: goal.id,
      name: goal.name,
      currency: goal.currency || homeCurrency,
      targetAmount: goal.targetAmount,
      deadline: goal.deadline ? formatCalendarDate(goal.deadline) : null,
      status: goal.status,
      plannedMonthly: goal.plannedMonthly,
      roundUpMultiple: goal.roundUpMultiple,
      note: goal.note,
      contributedAmount,
      progress,
      contributionCount: goal.contributions.length,
      contributions: goal.contributions.slice(0, 10).map((c) => ({
        id: c.id,
        amount: c.amount,
        date: formatCalendarDate(c.date),
        source: c.source,
        note: c.note,
      })),
    }
  })
}

export async function getGoal(
  ctx: ServiceContext,
  goalId: string,
  referenceDate?: string
) {
  const { today } = await workspaceToday(ctx)
  const effectiveToday = referenceDate ?? today

  const goal = await getDb().goal.findFirst({
    where: { id: goalId, workspaceId: ctx.workspaceId },
    include: {
      contributions: {
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
      },
    },
  })
  if (!goal) throw new NotFoundError("Goal not found.")

  const contributedAmount = goal.contributions.reduce(
    (sum, c) => sum + c.amount,
    BigInt(0)
  )
  const progress = calculateGoalProgress({
    targetAmount: goal.targetAmount,
    contributedAmount,
    deadline: goal.deadline ? formatCalendarDate(goal.deadline) : null,
    today: effectiveToday,
    recentContributions: goal.contributions.map((c) => ({
      date: formatCalendarDate(c.date),
      amount: c.amount,
    })),
  })

  return {
    id: goal.id,
    name: goal.name,
    currency: goal.currency,
    targetAmount: goal.targetAmount,
    deadline: goal.deadline ? formatCalendarDate(goal.deadline) : null,
    status: goal.status,
    plannedMonthly: goal.plannedMonthly,
    roundUpMultiple: goal.roundUpMultiple,
    note: goal.note,
    contributedAmount,
    progress,
    contributions: goal.contributions.map((c) => ({
      id: c.id,
      amount: c.amount,
      date: formatCalendarDate(c.date),
      source: c.source,
      note: c.note,
    })),
  }
}

export async function createGoal(
  ctx: ServiceContext,
  input: {
    name: string
    targetAmount: bigint
    currency?: string
    deadline?: string | null
    plannedMonthly?: bigint
    roundUpMultiple?: bigint
    note?: string | null
  }
) {
  assertCanWrite(ctx)
  const name = input.name.trim()
  if (!name) throw new ValidationError({ name: "Goal name is required." })
  if (input.targetAmount <= BigInt(0)) {
    throw new ValidationError({
      targetAmount: "Target amount must be greater than zero.",
    })
  }
  const { homeCurrency } = await workspaceToday(ctx)
  return getDb().goal.create({
    data: {
      workspaceId: ctx.workspaceId,
      name,
      currency: (input.currency ?? homeCurrency).toUpperCase(),
      targetAmount: input.targetAmount,
      deadline: input.deadline ? parseCalendarDate(input.deadline) : null,
      plannedMonthly:
        input.plannedMonthly && input.plannedMonthly > BigInt(0)
          ? input.plannedMonthly
          : BigInt(0),
      roundUpMultiple:
        input.roundUpMultiple && input.roundUpMultiple > BigInt(0)
          ? input.roundUpMultiple
          : BigInt(0),
      note: input.note?.trim() || null,
    },
  })
}

export async function updateGoal(
  ctx: ServiceContext,
  goalId: string,
  input: {
    name?: string
    targetAmount?: bigint
    deadline?: string | null
    status?: GoalStatusValue
    plannedMonthly?: bigint
    roundUpMultiple?: bigint
    note?: string | null
  }
) {
  assertCanWrite(ctx)
  const db = getDb()
  const existing = await db.goal.findFirst({
    where: { id: goalId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!existing) throw new NotFoundError("Goal not found.")

  if (input.targetAmount !== undefined && input.targetAmount <= BigInt(0)) {
    throw new ValidationError({
      targetAmount: "Target amount must be greater than zero.",
    })
  }

  return db.goal.update({
    where: { id: goalId },
    data: {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.targetAmount !== undefined
        ? { targetAmount: input.targetAmount }
        : {}),
      ...(input.deadline !== undefined
        ? {
            deadline: input.deadline ? parseCalendarDate(input.deadline) : null,
          }
        : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.plannedMonthly !== undefined
        ? {
            plannedMonthly:
              input.plannedMonthly > BigInt(0)
                ? input.plannedMonthly
                : BigInt(0),
          }
        : {}),
      ...(input.roundUpMultiple !== undefined
        ? {
            roundUpMultiple:
              input.roundUpMultiple > BigInt(0)
                ? input.roundUpMultiple
                : BigInt(0),
          }
        : {}),
      ...(input.note !== undefined ? { note: input.note?.trim() || null } : {}),
    },
  })
}

export async function deleteGoal(ctx: ServiceContext, goalId: string) {
  assertCanWrite(ctx)
  const result = await getDb().goal.deleteMany({
    where: { id: goalId, workspaceId: ctx.workspaceId },
  })
  if (result.count === 0) throw new NotFoundError("Goal not found.")
  return { id: goalId, deleted: true }
}

export async function addGoalContribution(
  ctx: ServiceContext,
  goalId: string,
  input: {
    amount: bigint
    date: string
    source?: string
    note?: string | null
  }
) {
  assertCanWrite(ctx)
  if (input.amount === BigInt(0)) {
    throw new ValidationError({ amount: "Amount cannot be zero." })
  }
  const db = getDb()
  const goal = await db.goal.findFirst({
    where: { id: goalId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!goal) throw new NotFoundError("Goal not found.")

  return db.goalContribution.create({
    data: {
      goalId: goal.id,
      amount: input.amount,
      date: parseCalendarDate(input.date),
      source: input.source?.trim() || "MANUAL",
      note: input.note?.trim() || null,
    },
  })
}

export async function deleteGoalContribution(
  ctx: ServiceContext,
  goalId: string,
  contributionId: string
) {
  assertCanWrite(ctx)
  const db = getDb()
  const goal = await db.goal.findFirst({
    where: { id: goalId, workspaceId: ctx.workspaceId },
    select: { id: true },
  })
  if (!goal) throw new NotFoundError("Goal not found.")

  const result = await db.goalContribution.deleteMany({
    where: { id: contributionId, goalId: goal.id },
  })
  if (result.count === 0) {
    throw new NotFoundError("Contribution not found.")
  }
  return { id: contributionId, deleted: true }
}

export async function getPlannedGoalReserve(
  ctx: ServiceContext,
  currency: string
): Promise<bigint> {
  const result = await getDb().goal.aggregate({
    where: {
      workspaceId: ctx.workspaceId,
      status: "ACTIVE",
      currency: currency.toUpperCase(),
    },
    _sum: { plannedMonthly: true },
  })
  return result._sum.plannedMonthly ?? BigInt(0)
}
