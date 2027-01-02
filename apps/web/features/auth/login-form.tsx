"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

import { authErrorMessage } from "./client-errors"

interface LoginFormProps {
  next: string
  reset?: boolean
}

function LoginForm({ next, reset = false }: LoginFormProps) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setUnverifiedEmail(null)
    const formData = new FormData(event.currentTarget)
    const email = String(formData.get("email") ?? "").trim()
    const password = String(formData.get("password") ?? "")
    setPending(true)

    const { data, error: signInError } = await authClient.signIn.email({
      email,
      password,
      rememberMe: true,
      callbackURL: next,
    })

    if (signInError) {
      if (
        signInError.code === "EMAIL_NOT_VERIFIED" ||
        signInError.status === 403
      ) {
        setUnverifiedEmail(email)
      }
      setError(
        authErrorMessage(signInError, "Could not sign in. Please try again.")
      )
      setPending(false)
      return
    }

    if (
      data &&
      typeof data === "object" &&
      "twoFactorRedirect" in data &&
      data.twoFactorRedirect
    ) {
      router.push(`/two-factor?next=${encodeURIComponent(next)}`)
      setPending(false)
      return
    }

    router.push(next)
    router.refresh()
  }

  async function handlePasskeySignIn() {
    setError(null)
    setUnverifiedEmail(null)
    setPending(true)
    try {
      const result = await authClient.signIn.passkey()
      if (result?.error) {
        setError(
          authErrorMessage(result.error, "Passkey sign-in was cancelled.")
        )
        setPending(false)
        return
      }
      router.push(next)
      router.refresh()
    } catch (err) {
      if (err instanceof Error && err.name === "NotAllowedError") {
        setError("Passkey sign-in was cancelled.")
      } else {
        setError("Could not sign in with a passkey. Try your password.")
      }
      setPending(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-accent-text uppercase">
          Ledger access
        </p>
        <h1 className="font-display text-3xl leading-none tracking-[-0.02em]">
          Sign in to Budgex
        </h1>
        <p className="text-sm text-muted-foreground">
          Open your private workspace and pick up where you left off.
        </p>
      </div>

      {reset ? (
        <p
          role="status"
          className="border border-positive/40 bg-positive/10 px-3 py-2 text-sm text-foreground"
        >
          Password updated. Sign in with your new password.
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{error}</p>
          {unverifiedEmail ? (
            <Link
              href={`/verify?email=${encodeURIComponent(unverifiedEmail)}`}
              className="mt-1 inline-block font-medium underline underline-offset-4"
            >
              Resend the verification email
            </Link>
          ) : null}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="login-email">Email</Label>
          <Input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            placeholder="you@example.com"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <Label htmlFor="login-password">Password</Label>
            <Link
              href="/forgot-password"
              className="font-mono text-[0.62rem] tracking-[0.12em] text-muted-foreground uppercase underline-offset-4 hover:text-foreground hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <Input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        <Button type="submit" disabled={pending} className="mt-1 w-full">
          {pending ? "Signing in..." : "Sign in"}
        </Button>
        <div className="flex items-center gap-3 text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">
          <span className="h-px flex-1 bg-border" />
          or
          <span className="h-px flex-1 bg-border" />
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={handlePasskeySignIn}
          className="w-full"
        >
          Sign in with a passkey
        </Button>
      </form>

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        New to Budgex?{" "}
        <Link
          href={`/signup${next !== "/dashboard" ? `?next=${encodeURIComponent(next)}` : ""}`}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  )
}

export { LoginForm }
