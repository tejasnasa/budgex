import type * as React from "react"
import { cn } from "cn"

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
  const color = TONE_VAR[tone]

  return (
    <div className={cn("flex w-full flex-col gap-1.5", className)}>
      <div className="flex w-full items-baseline justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        {valueText ? (
          <span
            data-slot="progress-value"
            className="ml-auto font-mono text-xs text-muted-foreground tabular-nums"
          >
            {valueText}
          </span>
        ) : null}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(clamped)}
        className="relative h-2.5 w-full overflow-hidden rounded-[1px] border border-foreground/25 bg-secondary"
      >
        <div
          data-slot="progress-indicator"
          className="h-full"
          style={{
            width: `${clamped}%`,
            backgroundColor: color,
            backgroundImage:
              tone === "negative"
                ? `repeating-linear-gradient(135deg, ${color} 0 4px, color-mix(in oklch, ${color} 45%, var(--card)) 4px 8px)`
                : undefined,
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex justify-between"
        >
          <span className="w-px bg-card/70" />
          <span className="w-px bg-card/70" />
          <span className="w-px bg-card/70" />
          <span className="w-px bg-card/70" />
          <span className="w-px bg-transparent" />
        </div>
      </div>
    </div>
  )
}

export { ProgressBar, type ProgressTone }
