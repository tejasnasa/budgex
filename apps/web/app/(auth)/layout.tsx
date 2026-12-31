import Link from "next/link"
import { headers } from "next/headers"
import { redirect } from "next/navigation"

import { BrandMark, BrandWordmark } from "@/components/brand"
import { getActiveContext } from "@/server/context"

export default async function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const active = await getActiveContext(await headers())
  if (active) redirect("/dashboard")

  return (
    <main className="relative flex min-h-svh flex-col items-center justify-center p-5 sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:48px_48px] opacity-35"
      />
      <div className="relative w-full max-w-md">
        <div className="mb-5 flex items-end justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-3 outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            <BrandMark />
            <BrandWordmark />
          </Link>
          <span className="font-mono text-[0.58rem] tracking-[0.18em] text-muted-foreground uppercase">
            Private by default
          </span>
        </div>

        <div className="relative overflow-hidden border border-border bg-card p-6 shadow-[4px_4px_0_var(--border)] sm:p-8">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-4 w-px bg-accent-text/35"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-0 right-0 size-5 border-b border-l border-border bg-background"
          />
          <div className="relative pl-4">{children}</div>
        </div>

        <p className="mt-4 text-center font-mono text-[0.58rem] tracking-[0.16em] text-muted-foreground uppercase">
          Ledger sheet · Accounts, budgets and goals in one place
        </p>
      </div>
    </main>
  )
}
