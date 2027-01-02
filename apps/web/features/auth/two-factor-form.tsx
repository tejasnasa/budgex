"use client"

import { useState, type FormEvent } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

export function TwoFactorForm({ next }: { next: string }) {
  const router = useRouter()
  const [mode, setMode] = useState<"totp" | "backup">("totp")
  const [code, setCode] = useState("")
  const [trustDevice, setTrustDevice] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setPending(true)
    const result =
      mode === "totp"
        ? await authClient.twoFactor.verifyTotp({
            code: code.trim(),
            trustDevice,
          })
        : await authClient.twoFactor.verifyBackupCode({
            code: code.trim(),
            trustDevice,
          })
    if (result.error) {
      setError(
        result.error.message ??
          "That code could not be verified. Check it and try again."
      )
      setPending(false)
      return
    }
    router.push(next)
    router.refresh()
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <p className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-accent-text uppercase">
          Account security
        </p>
        <h1 className="font-display text-3xl leading-none tracking-[-0.02em]">
          Two-factor verification
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code from your authenticator app, or use one of your
          backup codes.
        </p>
      </div>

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
          <Label htmlFor="two-factor-code">
            {mode === "totp" ? "Authenticator code" : "Backup code"}
          </Label>
          <Input
            id="two-factor-code"
            name="code"
            inputMode={mode === "totp" ? "numeric" : "text"}
            autoComplete="one-time-code"
            required
            autoFocus
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder={mode === "totp" ? "123456" : "XXXX-XXXX"}
          />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={trustDevice}
            onChange={(event) => setTrustDevice(event.target.checked)}
          />
          Trust this device for 30 days
        </label>
        <Button
          type="submit"
          disabled={pending || code.trim().length < 4}
          className="w-full"
        >
          {pending ? "Verifying..." : "Verify and continue"}
        </Button>
      </form>

      <button
        type="button"
        className="text-left text-sm font-medium text-primary underline-offset-4 hover:underline"
        onClick={() => {
          setMode((current) => (current === "totp" ? "backup" : "totp"))
          setCode("")
          setError(null)
        }}
      >
        {mode === "totp"
          ? "Use a backup code instead"
          : "Use your authenticator app instead"}
      </button>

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
