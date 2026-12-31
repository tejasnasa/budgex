import { AppShell } from "@/components/app-shell"
import { requireActiveContext } from "@/server/page-auth"

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const active = await requireActiveContext()
  return (
    <AppShell user={{ name: active.user.name, email: active.user.email }}>
      {children}
    </AppShell>
  )
}
