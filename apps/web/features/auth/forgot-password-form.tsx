"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

import { authErrorMessage } from "./client-errors"

function ForgotPasswordForm() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get("email") ?? "").trim()
    setPending(true)
    const { error: resetError } = await authClient.requestPasswordReset({
      email,
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setPending(false)
    if (resetError) {
      setError(
        authErrorMessage(
          resetError,
          "Could not send a reset link. Please try again."
        )
      )
      return
    }
    setSent(true)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-accent-text uppercase">
          Account recovery
        </p>
        <h1 className="font-display text-3xl leading-none tracking-[-0.02em]">
          Forgot your password?
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the email on your account and we will send a link to choose a
          new password.
        </p>
      </div>

      {sent ? (
        <p
          role="status"
          className="border border-positive/40 bg-positive/10 px-3 py-2 text-sm text-foreground"
        >
          If an account exists for that email, a reset link is on its way. It
          expires in one hour.
        </p>
      ) : null}

      {error ? (
        <p
          role="alert"
          className="border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="forgot-email">Email</Label>
          <Input
            id="forgot-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </div>
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Sending..." : "Send reset link"}
        </Button>
      </form>

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        Remembered it?{" "}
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

export { ForgotPasswordForm }
