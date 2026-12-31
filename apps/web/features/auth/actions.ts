"use server"

import { redirect } from "next/navigation"

import { signUpWithEmail } from "./service"

export interface SignUpState {
  status: "idle" | "error"
  message?: string
  fields?: Record<string, string>
  values?: { name: string; email: string }
}

export const initialSignUpState: SignUpState = { status: "idle" }

export async function signUpAction(
  _previous: SignUpState,
  formData: FormData
): Promise<SignUpState> {
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    password: String(formData.get("password") ?? ""),
  }

  const result = await signUpWithEmail(values)
  if (!result.ok) {
    return {
      status: "error",
      message: result.message,
      fields: result.fields,
      values: { name: values.name, email: values.email },
    }
  }

  redirect(`/verify?email=${encodeURIComponent(result.email)}`)
}
