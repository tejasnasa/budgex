"use server"

import { revalidatePath } from "next/cache"

import { askBudgex, parseQuickEntry, setAiEnabled } from "@/server/ai/services"
import { requireActiveContext } from "@/server/page-auth"

export async function askBudgexAction(question: string) {
  const { ctx } = await requireActiveContext()
  return await askBudgex(ctx, question)
}

export async function parseQuickEntryAction(text: string) {
  const { ctx } = await requireActiveContext()
  const today = new Date().toISOString().slice(0, 10)
  return await parseQuickEntry(ctx, text, today)
}

export async function setAiEnabledAction(enabled: boolean) {
  const { ctx } = await requireActiveContext()
  const res = await setAiEnabled(ctx, enabled)
  revalidatePath("/settings/ai")
  revalidatePath("/ask")
  return res
}
