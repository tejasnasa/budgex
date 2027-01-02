import type { Metadata } from "next"

import { TwoFactorForm } from "@/features/auth/two-factor-form"
import { safeNextPath } from "@/lib/auth-routes"

export const metadata: Metadata = {
  title: "Two-factor verification · Budgex",
}

export default async function TwoFactorPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>
}) {
  const params = await searchParams
  return <TwoFactorForm next={safeNextPath(params.next)} />
}
