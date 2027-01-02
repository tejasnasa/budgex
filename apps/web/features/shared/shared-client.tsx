"use client"

import { useState, useTransition } from "react"

import { formatMoney } from "@budgex/core"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { inviteMemberAction, settleBalanceAction } from "./actions"

export interface SharedOverviewProps {
  workspaceName: string
  homeCurrency: string
  canInvite: boolean
  canSettle: boolean
  members: Array<{
    id: string
    userId: string
    name: string
    email: string
    role: string
    balanceMinor: number
  }>
  invites: Array<{
    id: string
    email: string
    role: string
    expiresAt: string
  }>
  suggestedSettlements: Array<{
    fromUserId: string
    fromName: string
    toUserId: string
    toName: string
    amountMinor: number
  }>
  settlements: Array<{
    id: string
    fromName: string
    toName: string
    amountMinor: number
    currency: string
    date: string
    note: string | null
  }>
  activity: Array<{
    id: string
    actorName: string
    action: string
    summary: string
    createdAt: string
  }>
}

export function SharedClient(props: SharedOverviewProps) {
  const [email, setEmail] = useState("")
  const [role, setRole] = useState<"VIEWER" | "EDITOR">("VIEWER")
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleInvite(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setMessage(null)
    startTransition(async () => {
      try {
        await inviteMemberAction({ email, role })
        setEmail("")
        setMessage("Invite created.")
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not invite member."
        )
      }
    })
  }

  function handleSettle(s: {
    fromUserId: string
    toUserId: string
    amountMinor: number
  }) {
    setError(null)
    setMessage(null)
    startTransition(async () => {
      try {
        await settleBalanceAction(s)
        setMessage("Settlement recorded.")
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not record settlement."
        )
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          Shared
        </h1>
        <p className="text-sm text-muted-foreground">
          Members, simplified balances, settlements, and activity for{" "}
          {props.workspaceName}.
        </p>
      </div>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-foreground">{message}</p> : null}

      <section className="space-y-3 border border-border p-4">
        <h2 className="text-sm font-medium">Members &amp; balances</h2>
        <div className="divide-y divide-border text-sm">
          {props.members.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2"
            >
              <div>
                <p className="font-medium">
                  {m.name}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    ({m.role})
                  </span>
                </p>
                <p className="text-xs text-muted-foreground">{m.email}</p>
              </div>
              <span className="font-mono text-sm">
                {formatMoney(BigInt(m.balanceMinor), props.homeCurrency)}
              </span>
            </div>
          ))}
        </div>

        {props.canInvite ? (
          <form
            onSubmit={handleInvite}
            className="flex flex-col gap-2 border-t border-border pt-3 sm:flex-row"
          >
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="partner@example.com"
              aria-label="Invite email"
              className="text-base"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "VIEWER" | "EDITOR")}
              aria-label="Member role"
              className="h-9 border border-input bg-background px-2 text-sm"
            >
              <option value="VIEWER">Viewer</option>
              <option value="EDITOR">Editor</option>
            </select>
            <Button type="submit" disabled={isPending}>
              Invite
            </Button>
          </form>
        ) : null}

        {props.invites.length > 0 ? (
          <div className="border-t border-border pt-2 text-xs text-muted-foreground">
            Pending invites:{" "}
            {props.invites
              .map((i) => `${i.email} (${i.role}, expires ${i.expiresAt})`)
              .join(", ")}
          </div>
        ) : null}
      </section>

      <section className="space-y-3 border border-border p-4">
        <h2 className="text-sm font-medium">Suggested settlements</h2>
        {props.suggestedSettlements.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Everyone is settled up.
          </p>
        ) : (
          <div className="divide-y divide-border text-sm">
            {props.suggestedSettlements.map((s) => (
              <div
                key={`${s.fromUserId}-${s.toUserId}`}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <span>
                  {s.fromName} owes {s.toName}{" "}
                  <span className="font-mono">
                    {formatMoney(BigInt(s.amountMinor), props.homeCurrency)}
                  </span>
                </span>
                {props.canSettle ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => handleSettle(s)}
                  >
                    Mark settled
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3 border border-border p-4">
        <h2 className="text-sm font-medium">Activity log</h2>
        {props.activity.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No shared activity yet.
          </p>
        ) : (
          <div className="divide-y divide-border text-xs">
            {props.activity.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap justify-between gap-2 py-2"
              >
                <span>
                  <span className="font-medium">{a.actorName}</span>:{" "}
                  {a.summary}
                </span>
                <span className="font-mono text-muted-foreground">
                  {a.createdAt}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
