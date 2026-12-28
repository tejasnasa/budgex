"use client"

import {
  HIDDEN_AMOUNT,
  formatMoney,
  type FormatMoneyOptions,
  type MoneyAmount,
} from "@budgex/core"
import { cn } from "cn"

import { usePrivacy } from "@/components/privacy-provider"

interface MoneyProps {
  amountMinor: MoneyAmount
  currency: string
  className?: string
  locale?: string
  signDisplay?: FormatMoneyOptions["signDisplay"]
}

function Money({
  amountMinor,
  currency,
  className,
  locale,
  signDisplay,
}: MoneyProps) {
  const { hidden } = usePrivacy()

  if (hidden) {
    return (
      <span
        data-slot="money"
        data-private="true"
        className={cn(
          "inline-flex items-baseline gap-1 font-mono tabular-nums",
          className
        )}
      >
        <span aria-hidden="true" className="blur-[5px] select-none">
          {HIDDEN_AMOUNT}
        </span>
        <span className="sr-only">Amount hidden</span>
      </span>
    )
  }

  return (
    <span data-slot="money" className={cn("font-mono tabular-nums", className)}>
      {formatMoney(amountMinor, currency, { locale, signDisplay })}
    </span>
  )
}

export { Money }
