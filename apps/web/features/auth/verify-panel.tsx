"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

import { authErrorMessage } from "./client-errors"

interface VerifyPanelProps {
  initialEmail?: string
  linkError?: string
}

function VerifyPanel({ initialEmail = "", linkError }: VerifyPanelProps) {
  const [email, setEmail] = useState(initialEmail)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)

  async function handleResend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setSent(false)
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) {
      setError("Enter the email you signed up with.")
      return
    }
    setPending(true)
    const { error: sendError } = await authClient.sendVerificationEmail({
      email: cleanEmail,
      callbackURL: "/verify",
    })
    setPending(false)
    if (sendError) {
      setError(
        authErrorMessage(
          sendError,
          "Could not send a new link. Wait a moment and try again."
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
          Check your inbox
        </p>
        <h1 className="font-display text-3xl leading-none tracking-[-0.02em]">
          Verify your email
        </h1>
        <p className="text-sm text-muted-foreground">
          {initialEmail
            ? `We sent a verification link to ${initialEmail}. Open it to activate your workspace and sign in.`
            : "Open the verification link from your email to activate your workspace and sign in."}
        </p>
      </div>

      {linkError ? (
        <p
          role="alert"
          className="border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {linkError}
        </p>
      ) : null}

      {sent ? (
        <p
          role="status"
          className="border border-positive/40 bg-positive/10 px-3 py-2 text-sm text-foreground"
        >
          If that address needs verification, a new link is on its way.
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

      <form onSubmit={handleResend} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="verify-email">Email</Label>
          <Input
            id="verify-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
          />
        </div>
        <Button type="submit" disabled={pending} className="w-full">
          {pending ? "Sending..." : "Resend verification email"}
        </Button>
      </form>

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        Already verified?{" "}
        <Link
          href="/login"
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </div>
  )
}

export { VerifyPanel }
