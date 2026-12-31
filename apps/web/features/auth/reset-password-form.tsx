"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

import { authErrorMessage } from "./client-errors"

interface ResetPasswordFormProps {
  token?: string
}

function ResetPasswordForm({ token = "" }: ResetPasswordFormProps) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!token) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-accent-text uppercase">
            Account recovery
          </p>
          <h1 className="font-display text-3xl leading-none tracking-[-0.02em]">
            Reset link missing
          </h1>
          <p className="text-sm text-muted-foreground">
            Open the reset link from your email, or request a fresh one.
          </p>
        </div>
        <Button render={<Link href="/forgot-password" />} className="w-full">
          Request a new link
        </Button>
      </div>
    )
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const formData = new FormData(event.currentTarget)
    const newPassword = String(formData.get("password") ?? "")
    const confirmPassword = String(formData.get("confirmPassword") ?? "")
    if (newPassword !== confirmPassword) {
      setError("The two passwords do not match.")
      return
    }
    setPending(true)
    const { error: resetError } = await authClient.resetPassword({
      newPassword,
      token,
    })
    setPending(false)
    if (resetError) {
      setError(
        authErrorMessage(
          resetError,
          "Could not reset your password. Request a new link."
        )
      )
      return
    }
    router.push("/login?reset=1")
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-accent-text uppercase">
          Account recovery
        </p>
        <h1 className="font-display text-3xl leading-none tracking-[-0.02em]">
          Choose a new password
        </h1>
        <p className="text-sm text-muted-foreground">
          Make it at least 8 characters. Other signed-in devices will be signed
          out.
        </p>
      </div>

      {error ? (
        <div
          role="alert"
          className="border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{error}</p>
          <Link
            href="/forgot-password"
            className="mt-1 inline-block font-medium underline underline-offset-4"
          >
            Request a new link
          </Link>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reset-password">New password</Label>
          <Input
            id="reset-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            placeholder="At least 8 characters"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="reset-confirm">Confirm password</Label>
          <Input
            id="reset-confirm"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
          />
        </div>
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Saving..." : "Save new password"}
        </Button>
      </form>

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  )
}

export { ResetPasswordForm }
