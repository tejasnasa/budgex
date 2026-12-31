import type { Metadata } from "next"

import { VerifyPanel } from "@/features/auth/verify-panel"

export const metadata: Metadata = {
  title: "Verify email · Budgex",
}

const LINK_ERRORS: Record<string, string> = {
  TOKEN_EXPIRED:
    "That verification link expired. Request a new one below.",
  INVALID_TOKEN:
    "That verification link is invalid. Request a new one below.",
  INVALID_TOKEN_OR_USER_NOT_FOUND:
    "That verification link is invalid. Request a new one below.",
}

export default async function VerifyPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; error?: string }>
}) {
  const params = await searchParams
  return (
    <VerifyPanel
      initialEmail={params.email ?? ""}
      linkError={
        params.error
          ? (LINK_ERRORS[params.error] ?? LINK_ERRORS.INVALID_TOKEN)
          : undefined
      }
    />
  )
}
