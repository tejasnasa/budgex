"use server"

import { revalidatePath } from "next/cache"

import { requireActiveContext } from "@/server/page-auth"
import {
  createWorkspaceInvite,
  recordSettlement,
} from "@/server/services/sharing"

export async function inviteMemberAction(input: {
  email: string
  role: "EDITOR" | "VIEWER"
}) {
  const { ctx } = await requireActiveContext()
  const res = await createWorkspaceInvite(ctx, input)
  revalidatePath("/shared")
  return res
}

export async function settleBalanceAction(input: {
  fromUserId: string
  toUserId: string
  amountMinor: number
  note?: string
}) {
  const { ctx } = await requireActiveContext()
  const res = await recordSettlement(ctx, input)
  revalidatePath("/shared")
  return res
}
