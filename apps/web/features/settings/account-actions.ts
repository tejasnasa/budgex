"use server"

import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"

import { requireActiveContext } from "@/server/page-auth"
import {
  completeOnboarding,
  deleteUserAccount,
} from "@/server/services/account"

export async function completeOnboardingAction(input: {
  name: string
  homeCurrency: string
  timezone: string
  monthStartDay: number
  habitsEnabled: boolean
}) {
  const { ctx } = await requireActiveContext()
  await completeOnboarding(ctx, input)
  revalidatePath("/dashboard")
  revalidatePath("/settings")
  redirect("/dashboard")
}

export async function deleteAccountAction(confirmationText: string) {
  const { ctx } = await requireActiveContext()
  await deleteUserAccount(ctx, confirmationText)
  redirect("/")
}
