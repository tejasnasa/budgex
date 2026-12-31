"use server"

import { revalidatePath } from "next/cache"

import { AppError } from "@/server/errors"
import { requireActiveContext } from "@/server/page-auth"
import { updateProfile, revokeSession } from "@/server/services/profile"
import { updateWorkspace } from "@/server/services/workspaces"

export interface SettingsFormState {
  status: "idle" | "error" | "success"
  message?: string
  fields?: Record<string, string>
}

export const initialSettingsState: SettingsFormState = { status: "idle" }

function failure(error: unknown): SettingsFormState {
  if (error instanceof AppError) {
    return {
      status: "error",
      message: error.message,
      fields: error.fields,
    }
  }
  return { status: "error", message: "Could not save changes. Try again." }
}

export async function updateProfileAction(
  _previous: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const active = await requireActiveContext()
  const name = String(formData.get("name") ?? "").trim()
  if (!name) {
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fields: { name: "Name is required." },
    }
  }
  if (name.length > 80) {
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fields: { name: "Name must be 80 characters or fewer." },
    }
  }

  try {
    await updateProfile(active.ctx, { name })
    revalidatePath("/settings")
    return { status: "success", message: "Profile saved." }
  } catch (error) {
    return failure(error)
  }
}

export async function updateWorkspaceAction(
  _previous: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  const active = await requireActiveContext()
  const name = String(formData.get("name") ?? "").trim()
  const homeCurrency = String(formData.get("homeCurrency") ?? "")
    .trim()
    .toUpperCase()
  const timezone = String(formData.get("timezone") ?? "").trim()
  const monthStartDay = Number(formData.get("monthStartDay"))

  const fields: Record<string, string> = {}
  if (!name) fields.name = "Workspace name is required."
  if (!/^[A-Z]{3}$/.test(homeCurrency)) {
    fields.homeCurrency = "Use a three-letter currency code."
  }
  if (!timezone) fields.timezone = "Timezone is required."
  if (
    !Number.isInteger(monthStartDay) ||
    monthStartDay < 1 ||
    monthStartDay > 28
  ) {
    fields.monthStartDay = "Choose a day from 1 to 28."
  }
  if (Object.keys(fields).length > 0) {
    return {
      status: "error",
      message: "Please check the highlighted fields.",
      fields,
    }
  }

  try {
    await updateWorkspace(active.ctx, {
      name,
      homeCurrency,
      timezone,
      monthStartDay,
    })
    revalidatePath("/settings")
    revalidatePath("/dashboard")
    return { status: "success", message: "Workspace saved." }
  } catch (error) {
    return failure(error)
  }
}

export async function revokeSessionAction(
  sessionId: string
): Promise<SettingsFormState> {
  const active = await requireActiveContext()
  if (sessionId === active.sessionId) {
    return {
      status: "error",
      message: "Use sign out to end the session you are using now.",
    }
  }
  try {
    await revokeSession(active.ctx, sessionId)
    revalidatePath("/settings")
    return { status: "success", message: "Session revoked." }
  } catch (error) {
    return failure(error)
  }
}
