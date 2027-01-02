"use client"

import { useState, useTransition } from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { deleteAccountAction } from "./account-actions"

export function AccountDeletionCard() {
  const [confirmText, setConfirmText] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleDelete(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    startTransition(async () => {
      try {
        await deleteAccountAction(confirmText)
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not delete account."
        )
      }
    })
  }

  return (
    <div className="space-y-4 border border-destructive/40 p-4 text-sm">
      <div>
        <h2 className="font-medium text-destructive">Delete account</h2>
        <p className="text-xs text-muted-foreground">
          Export your data first. Deleting your account permanently removes your
          profile and personal workspaces.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            window.location.assign("/api/export/csv")
          }}
        >
          Export CSV
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            window.location.assign("/api/export/json")
          }}
        >
          Export JSON backup
        </Button>
      </div>
      <form
        onSubmit={handleDelete}
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <Input
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder='Type "DELETE" to confirm'
          aria-label="Type DELETE to confirm account deletion"
          className="max-w-xs text-base"
        />
        <Button
          type="submit"
          variant="destructive"
          disabled={isPending || confirmText.trim().toUpperCase() !== "DELETE"}
        >
          {isPending ? "Deleting..." : "Delete my account"}
        </Button>
      </form>
      {error ? <p className="text-xs text-destructive">{error}</p> : null}
    </div>
  )
}
