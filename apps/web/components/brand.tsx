import { cn } from "cn"

import { CardStackMark } from "@/components/logo-concepts"

interface BrandMarkProps {
  className?: string
}

function BrandMark({ className }: BrandMarkProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex size-8 shrink-0 shadow-[2px_2px_0_var(--foreground)]",
        className
      )}
    >
      <svg viewBox="0 0 64 64" className="size-full">
        <CardStackMark />
      </svg>
    </span>
  )
}

interface BrandWordmarkProps {
  subtitle?: boolean
  className?: string
}

function BrandWordmark({
  subtitle = true,
  className,
}: BrandWordmarkProps) {
  return (
    <span className={cn("flex min-w-0 flex-col leading-none", className)}>
      <span className="font-display text-[1.55rem] leading-none tracking-[-0.02em]">
        budgex
        <span aria-hidden="true" className="text-accent-text">
          .
        </span>
      </span>
      {subtitle ? (
        <span className="mt-1 font-mono text-[0.5rem] font-medium tracking-[0.22em] uppercase opacity-75">
          Personal ledger
        </span>
      ) : null}
    </span>
  )
}

export { BrandMark, BrandWordmark }
