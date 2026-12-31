import type { Metadata } from "next"

import { ResetPasswordForm } from "@/features/auth/reset-password-form"

export const metadata: Metadata = {
  title: "Reset password · Budgex",
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>
}) {
  const params = await searchParams
  return <ResetPasswordForm token={params.error ? "" : params.token} />
}
