import { z } from "zod"

import { getAuth } from "@/server/auth"
import { getDb } from "@/server/db"

export const signUpSchema = z.object({
  name: z.string().trim().min(1, "Tell us your name.").max(80, "Name is too long."),
  email: z.string().trim().toLowerCase().email("Enter a valid email address."),
  password: z
    .string()
    .min(8, "Use at least 8 characters.")
    .max(128, "Password is too long."),
})

export type SignUpInput = z.infer<typeof signUpSchema>

export type SignUpResult =
  | { ok: true; email: string }
  | { ok: false; message: string; fields?: Record<string, string> }

function readAuthError(error: unknown): {
  code?: string
  message?: string
  status?: number
} {
  if (typeof error !== "object" || error === null) return {}
  const value = error as {
    body?: { code?: string; message?: string }
    status?: string | number
    statusCode?: number
    message?: string
  }
  return {
    code: value.body?.code,
    message: value.body?.message ?? value.message,
    status:
      typeof value.status === "number"
        ? value.status
        : value.statusCode,
  }
}

/**
 * Creates an account through Better Auth after an explicit duplicate-email
 * check, so the sign-up form can show an error instead of redirecting. The
 * verification email is sent by Better Auth after the user transaction.
 */
export async function signUpWithEmail(
  input: unknown
): Promise<SignUpResult> {
  const parsed = signUpSchema.safeParse(input)
  if (!parsed.success) {
    const fields: Record<string, string> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "form"
      fields[key] ??= issue.message
    }
    return {
      ok: false,
      message: "Please check the highlighted fields.",
      fields,
    }
  }

  const { name, email, password } = parsed.data
  const existing = await getDb().user.findUnique({
    where: { email },
    select: { id: true },
  })
  if (existing) {
    return {
      ok: false,
      message: "An account with this email already exists. Sign in instead.",
      fields: { email: "This email is already registered." },
    }
  }

  try {
    await getAuth().api.signUpEmail({
      body: {
        name,
        email,
        password,
        callbackURL: "/verify",
      },
    })
    return { ok: true, email }
  } catch (error) {
    const detail = readAuthError(error)
    if (
      detail.code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" ||
      detail.code === "USER_ALREADY_EXISTS" ||
      detail.status === 422
    ) {
      return {
        ok: false,
        message: "An account with this email already exists. Sign in instead.",
        fields: { email: "This email is already registered." },
      }
    }
    if (detail.code === "PASSWORD_TOO_SHORT") {
      return {
        ok: false,
        message: "Please check the highlighted fields.",
        fields: { password: "Use at least 8 characters." },
      }
    }
    return {
      ok: false,
      message: "Could not create your account. Please try again.",
    }
  }
}
