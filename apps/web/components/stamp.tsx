import type * as React from "react"
import { cn } from "cn"

type StampTone = "positive" | "warning" | "negative" | "primary" | "muted"

const TONES: Record<StampTone, string> = {
  positive: "border-positive text-positive",
  warning: "border-warning text-warning",
  negative: "border-negative text-negative",
  primary: "border-primary text-primary",
  muted: "border-muted-foreground text-muted-foreground",
}

interface StampProps {
  children: React.ReactNode
  tone?: StampTone
  rotate?: "left" | "right" | "none"
  className?: string
}

function Stamp({
  children,
  tone = "muted",
  rotate = "left",
  className,
}: StampProps) {
  return (
    <span
      data-slot="stamp"
      className={cn(
        "inline-flex h-6 shrink-0 items-center justify-center rounded-[2px] border-2 bg-card px-2 font-mono text-[0.6rem] font-semibold tracking-[0.18em] whitespace-nowrap uppercase shadow-[inset_0_0_0_1px_var(--card)] select-none",
        TONES[tone],
        rotate === "left" && "-rotate-2",
        rotate === "right" && "rotate-2",
        className
      )}
    >
      {children}
    </span>
  )
}

export { Stamp, type StampTone }
