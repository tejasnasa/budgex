"use client"

import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { setAiEnabledAction } from "./actions"

export function AiSettingsClient(props: {
  initialEnabled: boolean
  configured: boolean
  usedToday: number
  dailyLimit: number
  canEdit: boolean
}) {
  const [enabled, setEnabled] = useState(props.initialEnabled)
  const [isPending, startTransition] = useTransition()
  const [status, setStatus] = useState<string | null>(null)

  function toggle() {
    setStatus(null)
    startTransition(async () => {
      try {
        const res = await setAiEnabledAction(!enabled)
        setEnabled(res.enabled)
        setStatus(
          res.enabled ? "AI features enabled." : "AI features disabled."
        )
      } catch (err) {
        setStatus(
          err instanceof Error ? err.message : "Could not update AI setting."
        )
      }
    })
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <h1 className="font-heading text-2xl font-semibold tracking-tight">
          AI settings
        </h1>
        <p className="text-sm text-muted-foreground">
          Control optional DeepSeek assistance. Budgex works completely with AI
          turned off.
        </p>
      </div>

      <section className="space-y-4 border border-border p-4 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="font-medium">Workspace AI assistance</p>
            <p className="text-xs text-muted-foreground">
              Emails and long account numbers are stripped before any prompt is
              sent. AI never modifies your ledger automatically.
            </p>
          </div>
          <Button
            variant={enabled ? "outline" : "default"}
            disabled={!props.canEdit || isPending}
            onClick={toggle}
          >
            {enabled ? "Disable AI" : "Enable AI"}
          </Button>
        </div>

        <div className="grid gap-2 border-t border-border pt-3 text-xs text-muted-foreground sm:grid-cols-3">
          <div>
            Server key: {props.configured ? "Configured" : "Not configured"}
          </div>
          <div>Status: {enabled ? "On" : "Off"}</div>
          <div>
            Usage today:{" "}
            <span className="font-mono">
              {props.usedToday}/{props.dailyLimit}
            </span>
          </div>
        </div>
        {status ? <p className="text-xs text-foreground">{status}</p> : null}
      </section>
    </div>
  )
}
