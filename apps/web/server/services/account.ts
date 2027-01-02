import { z } from "zod"

import type { ServiceContext } from "@/server/context"
import { getDb } from "@/server/db"
import { AppError } from "@/server/errors"
import { removeStoredFiles } from "./attachments"
import { deleteWorkspacesByIds } from "./workspaces"

export const onboardingSchema = z.object({
  name: z.string().min(1).max(80),
  homeCurrency: z
    .string()
    .length(3)
    .transform((v) => v.toUpperCase()),
  timezone: z.string().min(1).max(64),
  monthStartDay: z.number().int().min(1).max(31),
  habitsEnabled: z.boolean().default(false),
})

export async function completeOnboarding(
  ctx: ServiceContext,
  raw: z.input<typeof onboardingSchema>
) {
  if (ctx.role !== "OWNER") {
    throw new AppError(
      "FORBIDDEN",
      403,
      "Only workspace owners can update workspace setup."
    )
  }
  const data = onboardingSchema.parse(raw)
  await getDb().workspace.update({
    where: { id: ctx.workspaceId },
    data: {
      name: data.name,
      homeCurrency: data.homeCurrency,
      timezone: data.timezone,
      monthStartDay: data.monthStartDay,
      habitsEnabled: data.habitsEnabled,
      onboardingCompletedAt: new Date(),
    },
  })
  return { ok: true }
}

/**
 * Deletes the signed-in user's account and any workspaces they solely own.
 * Refuses if the user still owns a shared workspace with other members.
 */
export async function deleteUserAccount(
  ctx: ServiceContext,
  confirmationText: string
) {
  if (confirmationText.trim().toUpperCase() !== "DELETE") {
    throw new AppError(
      "VALIDATION_ERROR",
      400,
      "Type DELETE to confirm account deletion."
    )
  }

  const ownedMemberships = await getDb().member.findMany({
    where: { userId: ctx.userId, role: "OWNER" },
    select: {
      workspaceId: true,
      workspace: {
        select: {
          name: true,
          _count: { select: { members: true } },
        },
      },
    },
  })

  const sharedOwned = ownedMemberships.filter(
    (m) => m.workspace._count.members > 1
  )
  if (sharedOwned.length > 0) {
    throw new AppError(
      "CONFLICT",
      409,
      `Transfer ownership or remove other members from "${sharedOwned[0]!.workspace.name}" before deleting your account.`
    )
  }

  const soloWorkspaceIds = ownedMemberships.map((m) => m.workspaceId)
  const attachmentRows = soloWorkspaceIds.length
    ? await getDb().attachment.findMany({
        where: { workspaceId: { in: soloWorkspaceIds } },
        select: { storageKey: true },
      })
    : []

  await getDb().$transaction(async (tx) => {
    await deleteWorkspacesByIds(tx, soloWorkspaceIds)
    await tx.user.delete({ where: { id: ctx.userId } })
  })

  await removeStoredFiles(attachmentRows.map((row) => row.storageKey))
  return { ok: true }
}
