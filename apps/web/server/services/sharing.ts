import { createHash, randomBytes } from "node:crypto"
import { z } from "zod"

import { computeNetBalances, simplifySettlements } from "@budgex/core"
import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"

const inviteSchema = z.object({
  email: z.string().email(),
  role: z.enum(["EDITOR", "VIEWER"]).default("VIEWER"),
})

const settlementSchema = z.object({
  fromUserId: z.string().min(1),
  toUserId: z.string().min(1),
  amountMinor: z.number().int().positive(),
  note: z.string().max(200).optional(),
})

function hashToken(raw: string): string {
  return createHash("sha256").update(raw).digest("hex")
}

export async function getSharedOverview(ctx: ServiceContext) {
  const [workspace, members, invites, sharedTx, settlements, activity] =
    await Promise.all([
      getDb().workspace.findUnique({
        where: { id: ctx.workspaceId },
        select: { id: true, name: true, homeCurrency: true },
      }),
      getDb().member.findMany({
        where: { workspaceId: ctx.workspaceId },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: "asc" },
      }),
      getDb().invite.findMany({
        where: {
          workspaceId: ctx.workspaceId,
          acceptedAt: null,
          expiresAt: { gt: new Date() },
        },
        orderBy: { createdAt: "desc" },
      }),
      getDb().transaction.findMany({
        where: {
          workspaceId: ctx.workspaceId,
          deletedAt: null,
          expenseShares: { some: {} },
        },
        select: {
          id: true,
          createdById: true,
          homeAmount: true,
          expenseShares: { select: { memberUserId: true, amount: true } },
        },
      }),
      getDb().settlement.findMany({
        where: { workspaceId: ctx.workspaceId },
        orderBy: { date: "desc" },
        take: 30,
      }),
      getDb().activityLog.findMany({
        where: { workspaceId: ctx.workspaceId },
        include: { actor: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
        take: 25,
      }),
    ])

  const balances = computeNetBalances(
    sharedTx
      .filter((tx) => Boolean(tx.createdById))
      .map((tx) => ({
        paidByUserId: tx.createdById!,
        amountMinor: Number(tx.homeAmount),
        shares: tx.expenseShares.map((s) => ({
          userId: s.memberUserId,
          amountMinor: Number(s.amount),
        })),
      })),
    settlements.map((s) => ({
      fromUserId: s.fromUserId,
      toUserId: s.toUserId,
      amountMinor: Number(s.amount),
    }))
  )

  const suggested = simplifySettlements(balances)
  const nameById = new Map(members.map((m) => [m.user.id, m.user.name]))

  return {
    workspace: workspace ?? {
      id: ctx.workspaceId,
      name: "Workspace",
      homeCurrency: "INR",
    },
    members: members.map((m) => ({
      id: m.id,
      userId: m.user.id,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      balanceMinor: balances[m.user.id] ?? 0,
    })),
    invites: invites.map((inv) => ({
      id: inv.id,
      email: inv.email,
      role: inv.role,
      expiresAt: inv.expiresAt.toISOString().slice(0, 10),
    })),
    suggestedSettlements: suggested.map((s) => ({
      fromUserId: s.fromUserId,
      fromName: nameById.get(s.fromUserId) ?? "Member",
      toUserId: s.toUserId,
      toName: nameById.get(s.toUserId) ?? "Member",
      amountMinor: s.amountMinor,
    })),
    settlements: settlements.map((s) => ({
      id: s.id,
      fromName: nameById.get(s.fromUserId) ?? "Removed member",
      toName: nameById.get(s.toUserId) ?? "Removed member",
      amountMinor: Number(s.amount),
      currency: s.currency,
      date: s.date.toISOString().slice(0, 10),
      note: s.note,
    })),
    activity: activity.map((a) => ({
      id: a.id,
      actorName: a.actor?.name ?? "Removed member",
      action: a.action,
      summary: a.summary,
      createdAt: a.createdAt.toISOString().slice(0, 16).replace("T", " "),
    })),
  }
}

export async function createWorkspaceInvite(
  ctx: ServiceContext,
  raw: z.input<typeof inviteSchema>
) {
  if (ctx.role !== "OWNER") {
    throw new AppError("FORBIDDEN", 403, "Only owners can invite members.")
  }
  const data = inviteSchema.parse(raw)
  const rawToken = randomBytes(24).toString("base64url")
  const expiresAt = new Date(Date.now() + 7 * 86_400_000)

  const invite = await getDb().invite.create({
    data: {
      workspaceId: ctx.workspaceId,
      email: data.email.toLowerCase(),
      role: data.role,
      tokenHash: hashToken(rawToken),
      expiresAt,
    },
  })

  await getDb().activityLog.create({
    data: {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      entityType: "INVITE",
      entityId: invite.id,
      action: "INVITED",
      summary: `Invited ${invite.email} as ${invite.role}.`,
    },
  })

  return {
    id: invite.id,
    email: invite.email,
    role: invite.role,
    expiresAt: invite.expiresAt.toISOString().slice(0, 10),
  }
}

export async function recordSettlement(
  ctx: ServiceContext,
  raw: z.input<typeof settlementSchema>
) {
  if (ctx.role === "VIEWER") {
    throw new AppError("FORBIDDEN", 403, "Viewers cannot record settlements.")
  }
  const data = settlementSchema.parse(raw)
  if (data.fromUserId === data.toUserId) {
    throw new AppError("BAD_REQUEST", 400, "Cannot settle with yourself.")
  }
  const ws = await getDb().workspace.findUnique({
    where: { id: ctx.workspaceId },
    select: { homeCurrency: true },
  })
  const today = new Date().toISOString().slice(0, 10)
  const row = await getDb().settlement.create({
    data: {
      workspaceId: ctx.workspaceId,
      fromUserId: data.fromUserId,
      toUserId: data.toUserId,
      amount: BigInt(data.amountMinor),
      currency: ws?.homeCurrency ?? "INR",
      date: new Date(`${today}T00:00:00.000Z`),
      note: data.note,
    },
  })

  await getDb().activityLog.create({
    data: {
      workspaceId: ctx.workspaceId,
      actorId: ctx.userId,
      entityType: "SETTLEMENT",
      entityId: row.id,
      action: "SETTLED",
      summary: `Recorded settlement of ${data.amountMinor / 100}.`,
    },
  })

  return { id: row.id }
}

export async function addTransactionComment(
  ctx: ServiceContext,
  transactionId: string,
  body: string
) {
  const trimmed = body.trim()
  if (!trimmed) {
    throw new AppError("BAD_REQUEST", 400, "Comment cannot be empty.")
  }
  const tx = await getDb().transaction.findFirst({
    where: { id: transactionId, workspaceId: ctx.workspaceId, deletedAt: null },
    select: { id: true },
  })
  if (!tx) {
    throw new AppError("NOT_FOUND", 404, "Transaction not found.")
  }
  return await getDb().comment.create({
    data: {
      workspaceId: ctx.workspaceId,
      transactionId: tx.id,
      authorId: ctx.userId,
      body: trimmed.slice(0, 500),
    },
  })
}
