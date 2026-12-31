import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { getActiveContext, type ActiveContext } from "./context"

export async function requireActiveContext(): Promise<ActiveContext> {
  const active = await getActiveContext(await headers())
  if (!active) redirect("/login")
  return active
}
