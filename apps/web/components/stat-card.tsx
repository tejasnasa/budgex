import type * as React from "react"
import { cn } from "cn"

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"

interface StatCardProps {
  title: string
  value: React.ReactNode
  hint?: React.ReactNode
  icon?: React.ReactNode
  className?: string
}

function StatCard({ title, value, hint, icon, className }: StatCardProps) {
  return (
    <Card
      className={cn("gap-0 border-t-2 border-t-foreground", className)}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
        <CardTitle className="font-mono text-[0.62rem] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          {title}
        </CardTitle>
        {icon ? (
          <span
            aria-hidden="true"
            className="flex size-6 shrink-0 items-center justify-center rounded-[2px] border border-border bg-secondary/60 text-muted-foreground [&_svg]:size-3.5"
          >
            {icon}
          </span>
        ) : null}
      </CardHeader>
      <CardContent className="flex flex-col gap-1 pt-3">
        <div className="font-mono text-[1.6rem] leading-none font-medium tracking-[-0.03em] tabular-nums sm:text-[1.75rem]">
          {value}
        </div>
        {hint ? (
          <div className="text-xs leading-relaxed text-muted-foreground">
            {hint}
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

export { StatCard }
