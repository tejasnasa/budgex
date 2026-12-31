import type * as React from "react"
import { cn } from "cn"

interface PageHeaderProps {
  title: string
  eyebrow?: string
  description?: React.ReactNode
  actions?: React.ReactNode
  className?: string
}

function PageHeader({
  title,
  eyebrow,
  description,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <header data-slot="page-header" className={cn("flex flex-col", className)}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          {eyebrow ? (
            <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
              {eyebrow}
            </p>
          ) : null}
          <h1 className="font-display text-4xl leading-[0.92] font-normal tracking-[-0.015em] sm:text-5xl">
            {title}
          </h1>
          {description ? (
            <p className="max-w-prose text-sm leading-relaxed text-muted-foreground">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2 sm:pb-0.5">
            {actions}
          </div>
        ) : null}
      </div>
      <div aria-hidden="true" className="mt-4 flex flex-col gap-[3px]">
        <div className="h-[2px] w-full bg-foreground/80" />
        <div className="h-px w-full bg-foreground/40" />
      </div>
    </header>
  )
}

export { PageHeader }
