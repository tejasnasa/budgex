"use client"

import * as React from "react"
import {
  currencyDecimals,
  defaultLocaleFor,
  parseAmountInput,
} from "@budgex/core"
import { cn } from "cn"

import { Input } from "@/components/ui/input"

function currencySymbol(currency: string): string {
  const parts = new Intl.NumberFormat(defaultLocaleFor(currency), {
    style: "currency",
    currency,
    currencyDisplay: "narrowSymbol",
  }).formatToParts(0)
  return parts.find((part) => part.type === "currency")?.value ?? currency
}

interface AmountInputProps extends Omit<
  React.ComponentProps<typeof Input>,
  "type" | "value" | "defaultValue" | "onChange" | "onValueChange"
> {
  value: number | null
  onValueChange: (amountMinor: number | null) => void
  currency?: string
}

function AmountInput({
  id,
  value,
  onValueChange,
  currency = "INR",
  className,
  ...props
}: AmountInputProps) {
  const [text, setText] = React.useState(
    value === null ? "" : String(value / 10 ** currencyDecimals(currency))
  )
  const [error, setError] = React.useState<string | null>(null)
  const errorId = `${id ?? "amount"}-error`

  function handleChange(event: React.ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value
    setText(raw)

    if (raw.trim() === "") {
      setError(null)
      onValueChange(null)
      return
    }

    const result = parseAmountInput(raw, currency)
    if (result.ok) {
      setError(null)
      onValueChange(result.amountMinor)
    } else {
      setError(result.error)
      onValueChange(null)
    }
  }

  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5">
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground"
        >
          {currencySymbol(currency)}
        </span>
        <Input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          onChange={handleChange}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          className={cn("pl-8 font-mono tabular-nums", className)}
          {...props}
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export { AmountInput }
