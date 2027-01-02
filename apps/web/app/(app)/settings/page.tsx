import Link from "next/link"
import type { Metadata } from "next"
import { RiComputerLine, RiShieldCheckLine, RiUserLine } from "@remixicon/react"

import { PageHeader } from "@/components/page-header"
import { AccountDeletionCard } from "@/features/settings/account-deletion-card"
import { SecurityCard } from "@/features/settings/security-card"
import {
  ProfileForm,
  SessionsList,
  SignOutButton,
  WorkspaceForm,
  type SessionView,
} from "@/features/settings/settings-forms"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { requireActiveContext } from "@/server/page-auth"
import {
  getProfile,
  listPasskeys,
  listSessions,
} from "@/server/services/profile"
import { getWorkspace } from "@/server/services/workspaces"

export const metadata: Metadata = {
  title: "Settings · Budgex",
}

export default async function SettingsPage() {
  const active = await requireActiveContext()
  const [profile, workspace, sessions, passkeys] = await Promise.all([
    getProfile(active.ctx),
    getWorkspace(active.ctx),
    listSessions(active.ctx),
    listPasskeys(active.ctx),
  ])

  const sessionViews: SessionView[] = sessions.map((session) => ({
    id: session.id,
    ipAddress: session.ipAddress,
    userAgent: session.userAgent,
    createdAt: session.createdAt.toISOString(),
    expiresAt: session.expiresAt.toISOString(),
    current: session.id === active.sessionId,
  }))

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        description="Your profile, workspace defaults and signed-in devices."
        actions={<SignOutButton />}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RiUserLine aria-hidden="true" className="size-4" />
              Profile
            </CardTitle>
            <CardDescription>
              The name shown inside your workspace.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ProfileForm
              name={profile.name}
              email={profile.email}
              emailVerified={profile.emailVerified}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RiShieldCheckLine aria-hidden="true" className="size-4" />
              Workspace
            </CardTitle>
            <CardDescription>
              Currency, timezone and how reporting months begin.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <WorkspaceForm
              name={workspace.name}
              homeCurrency={workspace.homeCurrency}
              timezone={workspace.timezone}
              monthStartDay={workspace.monthStartDay}
              canEdit={active.ctx.role === "OWNER"}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RiComputerLine aria-hidden="true" className="size-4" />
            Signed-in sessions
          </CardTitle>
          <CardDescription>
            Revoke any device you do not recognize. Changing your password also
            signs out other devices.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SessionsList sessions={sessionViews} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <RiShieldCheckLine aria-hidden="true" className="size-4" />
            Security
          </CardTitle>
          <CardDescription>
            Two-factor authentication and passkeys for signing in.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <SecurityCard
            twoFactorEnabled={profile.twoFactorEnabled}
            passkeys={passkeys.map((passkey) => ({
              id: passkey.id,
              name: passkey.name,
              createdAt: passkey.createdAt.toISOString(),
              deviceType: passkey.deviceType,
            }))}
          />
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link
          href="/settings/ai"
          className="border border-border px-3 py-2 hover:bg-muted"
        >
          AI settings
        </Link>
        <Link
          href="/onboarding"
          className="border border-border px-3 py-2 hover:bg-muted"
        >
          Workspace setup
        </Link>
      </div>

      <AccountDeletionCard />
    </div>
  )
}
