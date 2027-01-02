"use client"

import { useActionState } from "react"
import Link from "next/link"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

import { signUpAction, type SignUpState } from "./actions"

const initialSignUpState: SignUpState = { status: "idle" }

function SignUpForm() {
  const [state, formAction, pending] = useActionState(
    signUpAction,
    initialSignUpState
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-accent-text uppercase">
          New ledger
        </p>
        <h1 className="font-display text-3xl leading-none tracking-[-0.02em]">
          Create your account
        </h1>
        <p className="text-sm text-muted-foreground">
          Start with a private workspace, a cash account and sensible starter
          categories.
        </p>
      </div>

      {state.status === "error" && state.message ? (
        <p
          role="alert"
          className="border border-destructive/50 bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          {state.message}
        </p>
      ) : null}

      <form action={formAction} className="flex flex-col gap-4" noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signup-name">Name</Label>
          <Input
            id="signup-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            defaultValue={state.values?.name ?? ""}
            aria-invalid={Boolean(state.fields?.name)}
            aria-describedby={
              state.fields?.name ? "signup-name-error" : undefined
            }
            placeholder="Your name"
          />
          {state.fields?.name ? (
            <p id="signup-name-error" className="text-xs text-destructive">
              {state.fields.name}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signup-email">Email</Label>
          <Input
            id="signup-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            defaultValue={state.values?.email ?? ""}
            aria-invalid={Boolean(state.fields?.email)}
            aria-describedby={
              state.fields?.email ? "signup-email-error" : undefined
            }
            placeholder="you@example.com"
          />
          {state.fields?.email ? (
            <p id="signup-email-error" className="text-xs text-destructive">
              {state.fields.email}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="signup-password">Password</Label>
          <Input
            id="signup-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            aria-invalid={Boolean(state.fields?.password)}
            aria-describedby="signup-password-hint"
            placeholder="At least 8 characters"
          />
          <p
            id="signup-password-hint"
            className="text-xs text-muted-foreground"
          >
            {state.fields?.password ?? "Use 8 characters or more."}
          </p>
        </div>
        <Button type="submit" disabled={pending} className="mt-1 w-full">
          {pending ? "Creating account..." : "Create account"}
        </Button>
      </form>

      <p className="border-t border-border pt-4 text-sm text-muted-foreground">
        Already have an account?{" "}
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

export { SignUpForm }
