"use client"

import { useState, useTransition, type FormEvent } from "react"
import { useRouter } from "next/navigation"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { authClient } from "@/lib/auth-client"

export interface PasskeyView {
  id: string
  name: string | null
  createdAt: string
  deviceType: string
}

function groupSecret(secret: string): string {
  return secret.replace(/(.{4})/g, "$1 ").trim()
}

export function SecurityCard({
  twoFactorEnabled,
  passkeys,
}: {
  twoFactorEnabled: boolean
  passkeys: PasskeyView[]
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [password, setPassword] = useState("")
  const [disablePassword, setDisablePassword] = useState("")
  const [code, setCode] = useState("")
  const [passkeyName, setPasskeyName] = useState("")
  const [setup, setSetup] = useState<{
    totpURI: string
    backupCodes: string[]
  } | null>(null)

  const secret = setup
    ? new URL(setup.totpURI).searchParams.get("secret")
    : null

  function run(task: () => Promise<void>) {
    setError(null)
    setMessage(null)
    startTransition(task)
  }

  function handleEnable(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      const result = await authClient.twoFactor.enable({ password })
      if (result.error) {
        setError(result.error.message ?? "Could not start two-factor setup.")
        return
      }
      if (result.data.method === "totp") {
        setSetup({
          totpURI: result.data.totpURI,
          backupCodes: result.data.backupCodes,
        })
      }
      setPassword("")
    })
  }

  function handleConfirmSetup(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      const result = await authClient.twoFactor.verifyTotp({
        code: code.trim(),
      })
      if (result.error) {
        setError(result.error.message ?? "That code could not be verified.")
        return
      }
      setSetup(null)
      setCode("")
      setMessage("Two-factor authentication is now on.")
      router.refresh()
    })
  }

  function handleDisable(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      const result = await authClient.twoFactor.disable({
        password: disablePassword,
      })
      if (result.error) {
        setError(
          result.error.message ??
            "Could not turn off two-factor authentication."
        )
        return
      }
      setDisablePassword("")
      setMessage("Two-factor authentication is off.")
      router.refresh()
    })
  }

  function handleAddPasskey(event: FormEvent) {
    event.preventDefault()
    run(async () => {
      try {
        const result = await authClient.passkey.addPasskey({
          name: passkeyName.trim() || undefined,
        })
        if (result?.error) {
          setError(result.error.message ?? "Could not add the passkey.")
          return
        }
        setPasskeyName("")
        setMessage("Passkey added.")
        router.refresh()
      } catch (err) {
        if (err instanceof Error && err.name === "NotAllowedError") {
          setError("Passkey setup was cancelled.")
        } else {
          setError("Could not add the passkey on this device.")
        }
      }
    })
  }

  function handleDeletePasskey(id: string) {
    run(async () => {
      const result = await authClient.passkey.deletePasskey({ id })
      if (result?.error) {
        setError(result.error.message ?? "Could not remove the passkey.")
        return
      }
      setMessage("Passkey removed.")
      router.refresh()
    })
  }

  return (
    <div className="space-y-6 text-sm">
      {message ? (
        <p
          role="status"
          className="border border-positive/40 bg-positive/10 px-3 py-2 text-xs"
        >
          {message}
        </p>
      ) : null}
      {error ? (
        <p
          role="alert"
          className="border border-destructive/50 bg-destructive/10 px-3 py-2 text-xs text-destructive"
        >
          {error}
        </p>
      ) : null}

      <section className="space-y-3" aria-labelledby="two-factor-heading">
        <div>
          <h3 id="two-factor-heading" className="font-medium">
            Authenticator app (2FA)
          </h3>
          <p className="text-xs text-muted-foreground">
            {twoFactorEnabled
              ? "A time-based code is required after your password when you sign in."
              : "Add a second step at sign-in with a code from an authenticator app."}
          </p>
        </div>

        {setup ? (
          <form
            onSubmit={handleConfirmSetup}
            className="space-y-3 border border-border p-3"
          >
            <p className="text-xs">
              Add this account to your authenticator app using the setup key
              below, or open the otpauth link. Then enter the 6-digit code to
              finish.
            </p>
            {secret ? (
              <div className="space-y-1">
                <p className="text-xs font-medium">Setup key</p>
                <code className="block border border-border bg-muted px-2 py-1.5 font-mono text-xs break-all">
                  {groupSecret(secret)}
                </code>
              </div>
            ) : null}
            <p className="text-xs break-all text-muted-foreground">
              {setup.totpURI}
            </p>
            <div className="space-y-1">
              <p className="text-xs font-medium">Backup codes</p>
              <p className="text-xs text-muted-foreground">
                Store these somewhere safe. Each code works once if you lose
                your device.
              </p>
              <ul className="grid grid-cols-2 gap-1 font-mono text-xs">
                {setup.backupCodes.map((backupCode) => (
                  <li
                    key={backupCode}
                    className="border border-border px-2 py-1"
                  >
                    {backupCode}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="two-factor-confirm-code">Verification code</Label>
              <Input
                id="two-factor-confirm-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                required
              />
            </div>
            <div className="flex gap-2">
              <Button
                type="submit"
                disabled={isPending || code.trim().length < 6}
              >
                {isPending ? "Verifying..." : "Verify and turn on"}
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSetup(null)
                  setCode("")
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : twoFactorEnabled ? (
          <form
            onSubmit={handleDisable}
            className="space-y-3 border border-border p-3"
          >
            <p className="text-xs font-medium text-positive">
              Two-factor authentication is on.
            </p>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="two-factor-disable-password">
                Confirm your password to turn it off
              </Label>
              <Input
                id="two-factor-disable-password"
                type="password"
                autoComplete="current-password"
                value={disablePassword}
                onChange={(event) => setDisablePassword(event.target.value)}
                required
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={isPending || !disablePassword}
            >
              {isPending ? "Turning off..." : "Turn off 2FA"}
            </Button>
          </form>
        ) : (
          <form
            onSubmit={handleEnable}
            className="space-y-3 border border-border p-3"
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="two-factor-enable-password">
                Confirm your password to begin
              </Label>
              <Input
                id="two-factor-enable-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={isPending || !password}>
              {isPending ? "Starting..." : "Set up 2FA"}
            </Button>
          </form>
        )}
      </section>

      <section
        className="space-y-3 border-t border-border pt-4"
        aria-labelledby="passkeys-heading"
      >
        <div>
          <h3 id="passkeys-heading" className="font-medium">
            Passkeys
          </h3>
          <p className="text-xs text-muted-foreground">
            Sign in with your device biometrics or security key instead of a
            password.
          </p>
        </div>

        {passkeys.length > 0 ? (
          <ul className="space-y-2">
            {passkeys.map((passkey) => (
              <li
                key={passkey.id}
                className="flex flex-wrap items-center justify-between gap-2 border border-border px-3 py-2"
              >
                <span>
                  <span className="block font-medium">
                    {passkey.name || "Passkey"}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    Added {new Date(passkey.createdAt).toLocaleDateString()}
                  </span>
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={() => handleDeletePasskey(passkey.id)}
                >
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            No passkeys registered yet.
          </p>
        )}

        <form
          onSubmit={handleAddPasskey}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <div className="flex flex-1 flex-col gap-1.5">
            <Label htmlFor="passkey-name">Passkey label (optional)</Label>
            <Input
              id="passkey-name"
              value={passkeyName}
              onChange={(event) => setPasskeyName(event.target.value)}
              placeholder="Work laptop"
            />
          </div>
          <Button type="submit" variant="outline" disabled={isPending}>
            {isPending ? "Working..." : "Add passkey"}
          </Button>
        </form>
      </section>
    </div>
  )
}
