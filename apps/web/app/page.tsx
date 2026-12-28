import Link from "next/link"

import { Button } from "@/components/ui/button"

export default function Page() {
  return (
    <main className="flex min-h-svh items-center p-6">
      <div className="flex max-w-md min-w-0 flex-col gap-4">
        <h1 className="font-heading text-3xl font-medium tracking-tight">
          Budgex
        </h1>
        <p className="text-sm leading-loose text-muted-foreground">
          Know where your money goes. Record spending, plan a budget, and reach
          your savings goals.
        </p>
        <div>
          <Button render={<Link href="/dashboard" />}>Open demo</Button>
        </div>
      </div>
    </main>
  )
}
