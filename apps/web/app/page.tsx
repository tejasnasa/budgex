import Link from "next/link"

import { BrandMark } from "@/components/brand"
import { Stamp } from "@/components/stamp"
import { Button } from "@/components/ui/button"

export default function Page() {
  return (
    <main className="flex min-h-svh items-center p-6 sm:p-10">
      <div className="relative mx-auto flex w-full max-w-2xl flex-col gap-6 overflow-hidden border border-border bg-card p-8 shadow-[4px_4px_0_var(--border)] sm:p-12">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-5 w-px bg-accent-text/35 sm:left-7"
        />
        <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
          Statement sheet · No. 01
        </p>
        <div className="flex items-center gap-4">
          <BrandMark className="size-11 sm:size-14" />
          <h1 className="font-display text-5xl leading-[0.88] tracking-[-0.02em] sm:text-7xl">
            budgex
            <span aria-hidden="true" className="text-accent-text">
              .
            </span>
          </h1>
        </div>
        <div aria-hidden="true" className="flex flex-col gap-[3px]">
          <div className="h-[2px] w-full bg-foreground/80" />
          <div className="h-px w-full bg-foreground/40" />
        </div>
        <p className="max-w-prose text-sm leading-relaxed text-muted-foreground sm:text-base">
          Know where your money goes. Record spending, plan a budget, and reach
          your savings goals in one plain-spoken ledger.
        </p>
        <div className="flex flex-wrap items-center gap-4 pt-1">
          <Button size="lg" render={<Link href="/dashboard" />}>
            Open the ledger
          </Button>
          <Stamp tone="muted" rotate="right">
            Demo data
          </Stamp>
        </div>
      </div>
    </main>
  )
}
