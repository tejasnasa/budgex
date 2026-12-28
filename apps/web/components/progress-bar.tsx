import type * as React from "react"
import { cn } from "cn"

import { Progress, ProgressLabel } from "@/components/ui/progress"

type ProgressTone = "primary" | "positive" | "warning" | "negative"

const TONE_VAR: Record<ProgressTone, string> = {
  primary: "var(--primary)",
  positive: "var(--positive)",
  warning: "var(--warning)",
  negative: "var(--negative)",
}

interface ProgressBarProps {
  label: string
  value: number
  valueText?: React.ReactNode
  tone?: ProgressTone
  className?: string
}

function ProgressBar({
  label,
  value,
  valueText,
  tone = "primary",
  className,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, value))

  return (
    <Progress
      value={clamped}
      aria-label={label}
      style={{ "--progress-color": TONE_VAR[tone] } as React.CSSProperties}
      className={cn(
        "flex w-full flex-col gap-1.5",
        "[&_[data-slot=progress-indicator]]:bg-(--progress-color)",
        "[&_[data-slot=progress-track]]:h-1.5",
        className
      )}
    >
      <div className="flex w-full items-baseline justify-between gap-2">
        <ProgressLabel>{label}</ProgressLabel>
        {valueText ? (
          <span
            data-slot="progress-value"
            className="ml-auto font-mono text-sm text-muted-foreground tabular-nums"
          >
            {valueText}
          </span>
        ) : null}
      </div>
    </Progress>
  )
}

export { ProgressBar, type ProgressTone }
