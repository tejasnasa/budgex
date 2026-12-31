import type { Metadata } from "next"

import { LoginForm } from "@/features/auth/login-form"
import { safeNextPath } from "@/lib/auth-routes"

export const metadata: Metadata = {
  title: "Sign in · Budgex",
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>
}) {
  const params = await searchParams
  return (
    <LoginForm
      next={safeNextPath(params.next)}
      reset={params.reset === "1"}
    />
  )
}
