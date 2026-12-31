"use client"

import { useActionState, useEffect } from "react"
import { useRouter } from "next/navigation"
import { RiLogoutBoxRLine } from "@remixicon/react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

import {
  revokeSessionAction,
  updateProfileAction,
  updateWorkspaceAction,
  type SettingsFormState,
} from "./actions"

const initialSettingsState: SettingsFormState = { status: "idle" }

function Feedback({
  status,
  message,
}: {
  status: "idle" | "error" | "success"
  message?: string
}) {
  if (status === "idle" || !message) return null
  return (
    <p
      role={status === "error" ? "alert" : "status"}
      className={
        status === "error"
          ? "border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
          : "border border-positive/40 bg-positive/10 px-3 py-2 text-sm text-foreground"
      }
    >
      {message}
    </p>
  )
}

function ProfileForm({
  name,
  email,
  emailVerified,
}: {
  name: string
  email: string
  emailVerified: boolean
}) {
  const [state, formAction, pending] = useActionState(
    updateProfileAction,
    initialSettingsState
  )

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <Feedback status={state.status} message={state.message} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="settings-name">Name</Label>
        <Input
          id="settings-name"
          name="name"
          defaultValue={name}
          autoComplete="name"
          required
          aria-invalid={Boolean(state.fields?.name)}
        />
        {state.fields?.name ? (
          <p className="text-xs text-destructive">{state.fields.name}</p>
        ) : null}
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="settings-email">Email</Label>
        <Input id="settings-email" value={email} readOnly disabled />
        <p className="text-xs text-muted-foreground">
          {emailVerified
            ? "Verified. Email changes arrive with account security settings."
            : "Not verified yet. Check your inbox for the verification link."}
        </p>
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save profile"}
        </Button>
      </div>
    </form>
  )
}

function WorkspaceForm({
  name,
  homeCurrency,
  timezone,
  monthStartDay,
  canEdit,
}: {
  name: string
  homeCurrency: string
  timezone: string
  monthStartDay: number
  canEdit: boolean
}) {
  const [state, formAction, pending] = useActionState(
    updateWorkspaceAction,
    initialSettingsState
  )

  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <Feedback status={state.status} message={state.message} />
      {!canEdit ? (
        <p className="border border-border bg-secondary/50 px-3 py-2 text-sm text-muted-foreground">
          Only the workspace owner can change these settings.
        </p>
      ) : null}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="workspace-name">Workspace name</Label>
        <Input
          id="workspace-name"
          name="name"
          defaultValue={name}
          required
          disabled={!canEdit}
          aria-invalid={Boolean(state.fields?.name)}
        />
        {state.fields?.name ? (
          <p className="text-xs text-destructive">{state.fields.name}</p>
        ) : null}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="workspace-currency">Home currency</Label>
          <Input
            id="workspace-currency"
            name="homeCurrency"
            defaultValue={homeCurrency}
            maxLength={3}
            required
            disabled={!canEdit}
            aria-invalid={Boolean(state.fields?.homeCurrency)}
          />
          {state.fields?.homeCurrency ? (
            <p className="text-xs text-destructive">
              {state.fields.homeCurrency}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="workspace-month-start">Month starts on</Label>
          <Input
            id="workspace-month-start"
            name="monthStartDay"
            type="number"
            min={1}
            max={28}
            defaultValue={String(monthStartDay)}
            required
            disabled={!canEdit}
            aria-invalid={Boolean(state.fields?.monthStartDay)}
          />
          {state.fields?.monthStartDay ? (
            <p className="text-xs text-destructive">
              {state.fields.monthStartDay}
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="workspace-timezone">Timezone</Label>
        <Input
          id="workspace-timezone"
          name="timezone"
          defaultValue={timezone}
          required
          disabled={!canEdit}
          aria-invalid={Boolean(state.fields?.timezone)}
        />
        {state.fields?.timezone ? (
          <p className="text-xs text-destructive">{state.fields.timezone}</p>
        ) : null}
        <p className="text-xs text-muted-foreground">
          Use an IANA name such as Asia/Kolkata or Europe/London.
        </p>
      </div>
      <div>
        <Button type="submit" disabled={!canEdit || pending}>
          {pending ? "Saving..." : "Save workspace"}
        </Button>
      </div>
    </form>
  )
}

interface SessionView {
  id: string
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  expiresAt: string
  current: boolean
}

function deviceLabel(userAgent: string | null): string {
  if (!userAgent) return "Unknown device"
  if (/iphone|ipad/i.test(userAgent)) return "iOS device"
  if (/android/i.test(userAgent)) return "Android device"
  if (/edg\//i.test(userAgent)) return "Edge on desktop"
  if (/chrome\//i.test(userAgent)) return "Chrome on desktop"
  if (/firefox\//i.test(userAgent)) return "Firefox on desktop"
  if (/safari\//i.test(userAgent)) return "Safari on desktop"
  return "Browser session"
}

function RevokeSessionButton({ sessionId }: { sessionId: string }) {
  const router = useRouter()
  const action = revokeSessionAction.bind(null, sessionId)
  const [state, formAction, pending] = useActionState(
    action,
    initialSettingsState
  )

  useEffect(() => {
    if (state.status === "success") router.refresh()
  }, [state.status, router])

  return (
    <form action={formAction} className="flex flex-col items-end gap-1">
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {pending ? "Revoking..." : "Revoke"}
      </Button>
      {state.status === "error" && state.message ? (
        <p className="max-w-48 text-right text-xs text-destructive">
          {state.message}
        </p>
      ) : null}
    </form>
  )
}

function SessionsList({ sessions }: { sessions: SessionView[] }) {
  if (sessions.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        No active sessions were found for this account.
      </p>
    )
  }

  return (
    <ul className="flex flex-col divide-y divide-border">
      {sessions.map((session) => (
        <li
          key={session.id}
          className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">
                {deviceLabel(session.userAgent)}
              </span>
              {session.current ? (
                <span className="border border-positive/40 bg-positive/10 px-1.5 py-0.5 font-mono text-[0.58rem] tracking-[0.12em] text-foreground uppercase">
                  This device
                </span>
              ) : null}
            </div>
            <p className="font-mono text-[0.68rem] tracking-[0.04em] text-muted-foreground">
              {session.ipAddress ?? "IP unavailable"} · started{" "}
              {new Date(session.createdAt).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
          {session.current ? (
            <span className="font-mono text-[0.62rem] tracking-[0.12em] text-muted-foreground uppercase">
              Active now
            </span>
          ) : (
            <RevokeSessionButton sessionId={session.id} />
          )}
        </li>
      ))}
    </ul>
  )
}

function SignOutButton() {
  const router = useRouter()
  return (
    <Button
      type="button"
      variant="outline"
      onClick={async () => {
        await authClient.signOut()
        router.push("/login")
        router.refresh()
      }}
    >
      <RiLogoutBoxRLine aria-hidden="true" />
      Sign out
    </Button>
  )
}

export {
  ProfileForm,
  SessionsList,
  SignOutButton,
  WorkspaceForm,
  type SessionView,
}
