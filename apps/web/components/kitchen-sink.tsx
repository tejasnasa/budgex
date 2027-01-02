"use client"

import * as React from "react"
import { RiInboxLine, RiPieChart2Line, RiWallet3Line } from "@remixicon/react"

import { AmountInput } from "@/components/amount-input"
import { CategoryIcon } from "@/components/category-icon"
import { EmptyState, ErrorState, LoadingState } from "@/components/data-states"
import { LOGO_CONCEPTS, LogoLockup } from "@/components/logo-concepts"
import { Money } from "@/components/money"
import { ProgressBar } from "@/components/progress-bar"
import { ResponsiveDialog } from "@/components/responsive-dialog"
import { Stamp } from "@/components/stamp"
import { StatCard } from "@/components/stat-card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Label } from "@/components/ui/label"

const STATUS_TOKENS = [
  "positive",
  "positive-foreground",
  "warning",
  "warning-foreground",
  "negative",
  "negative-foreground",
  "accent-text",
] as const

const COLOR_TOKENS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "primary",
  "primary-foreground",
  "secondary",
  "secondary-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "destructive",
  "border",
  "ring",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
] as const

function Swatch({ token }: { token: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div
        className="h-12 rounded-[2px] border border-border"
        style={{ backgroundColor: `var(--${token})` }}
      />
      <span className="font-mono text-[0.7rem] text-muted-foreground">
        --{token}
      </span>
    </div>
  )
}

function KitchenSink() {
  const [amount, setAmount] = React.useState<number | null>(null)
  const [dialogOpen, setDialogOpen] = React.useState(false)

  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
          Development only · Ledger system
        </p>
        <h1 className="font-display text-4xl leading-none tracking-tight sm:text-5xl">
          Kitchen sink
        </h1>
        <p className="text-sm text-muted-foreground">
          Every token and shared piece on one page. Not available in production.
        </p>
        <div aria-hidden="true" className="flex flex-col gap-[3px]">
          <div className="h-[2px] w-full bg-foreground/80" />
          <div className="h-px w-full bg-foreground/40" />
        </div>
      </header>

      <Card>
        <CardHeader>
          <CardTitle>Logo concepts</CardTitle>
          <CardDescription>
            Six vector directions, shown with full lockup and small mark. Pick a
            number and it can be wired through the shell, favicon and landing
            page.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2">
          {LOGO_CONCEPTS.map((concept) => {
            const Mark = concept.Mark
            return (
              <article
                key={concept.id}
                className="flex flex-col gap-3 border border-border bg-background/50 p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-mono text-[0.62rem] font-medium tracking-[0.2em] text-muted-foreground uppercase">
                    {concept.number} · {concept.name}
                  </h3>
                  <svg
                    viewBox="0 0 64 64"
                    aria-hidden="true"
                    className="size-10 shrink-0"
                  >
                    <Mark />
                  </svg>
                </div>
                <div className="flex items-center rounded-[2px] border border-border bg-card px-4 py-3 shadow-[2px_2px_0_var(--border)]">
                  <LogoLockup concept={concept} />
                </div>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {concept.description}
                </p>
              </article>
            )
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rubber stamps</CardTitle>
          <CardDescription>
            Status marks, pressed slightly off square until they matter.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-4">
          <Stamp tone="positive">On track</Stamp>
          <Stamp tone="warning" rotate="right">
            Nearly full
          </Stamp>
          <Stamp tone="negative">Over limit</Stamp>
          <Stamp tone="primary" rotate="none">
            Posted
          </Stamp>
          <Stamp tone="muted" rotate="left">
            Sample data
          </Stamp>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status and accent tokens</CardTitle>
          <CardDescription>
            Defined for light and dark mode, checked for WCAG AA contrast.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {STATUS_TOKENS.map((token) => (
            <Swatch key={token} token={token} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Base tokens</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-3 gap-3 sm:grid-cols-6 lg:grid-cols-9">
          {COLOR_TOKENS.map((token) => (
            <Swatch key={token} token={token} />
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Category colors and icons</CardTitle>
          <CardDescription>
            Twelve colors, used for categories and charts.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-4 gap-4 sm:grid-cols-6 lg:grid-cols-12">
          {Array.from({ length: 12 }, (_, index) => (
            <div key={index} className="flex flex-col items-center gap-2">
              <CategoryIcon
                icon={
                  ["food", "transport", "rent", "shopping", "bills", "health"][
                    index % 6
                  ]
                }
                color={index + 1}
                label={`Category color ${index + 1}`}
                size="lg"
              />
              <div
                className="h-2 w-12 rounded-[1px]"
                style={{ backgroundColor: `var(--category-${index + 1})` }}
              />
              <span className="font-mono text-[0.7rem] text-muted-foreground">
                {index + 1}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Money and amounts</CardTitle>
          <CardDescription>
            Indian grouping for INR; other currencies use their own decimals.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div className="grid gap-3 text-lg sm:grid-cols-2 lg:grid-cols-4">
            <Money amountMinor={12345600} currency="INR" />
            <Money amountMinor={12345600} currency="USD" />
            <Money amountMinor={123456} currency="JPY" />
            <Money amountMinor={123456780} currency="KWD" />
            <Money amountMinor={-123450} currency="INR" />
            <Money
              amountMinor={8500000}
              currency="INR"
              signDisplay="always"
              className="text-positive"
            />
          </div>
          <div className="flex max-w-xs flex-col gap-2">
            <Label htmlFor="kitchen-amount">Amount input</Label>
            <AmountInput
              id="kitchen-amount"
              value={amount}
              onValueChange={setAmount}
              placeholder="0.00"
            />
            <p className="text-xs text-muted-foreground">
              Parsed minor units: {amount === null ? "none" : amount}
            </p>
          </div>
        </CardContent>
      </Card>

      <section className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <StatCard
          title="Income this month"
          value={<Money amountMinor={8500000} currency="INR" />}
          hint="2 payments received"
          icon={<RiWallet3Line />}
        />
        <StatCard
          title="Spent this month"
          value={<Money amountMinor={3020450} currency="INR" />}
          hint="7 expenses"
          icon={<RiPieChart2Line />}
        />
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Progress bars</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <ProgressBar
              label="Food"
              value={21}
              tone="positive"
              valueText="21%"
            />
            <ProgressBar
              label="Bills"
              value={88}
              tone="warning"
              valueText="88%"
            />
            <ProgressBar
              label="Shopping"
              value={112}
              tone="negative"
              valueText="Over by 12%"
            />
          </CardContent>
        </Card>
      </section>

      <Card>
        <CardHeader>
          <CardTitle>Buttons, badges and fields</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-2">
          <Button>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Delete</Button>
          <Badge>Default</Badge>
          <Badge variant="secondary">Secondary</Badge>
          <Badge variant="outline">Outline</Badge>
          <Badge variant="destructive">Over budget</Badge>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Loading state</CardTitle>
          </CardHeader>
          <CardContent>
            <LoadingState rows={3} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Empty state</CardTitle>
          </CardHeader>
          <CardContent>
            <EmptyState
              icon={<RiInboxLine />}
              title="No transactions yet"
              description="Add your first expense to see it here."
              action={<Button size="sm">Add transaction</Button>}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Error state</CardTitle>
          </CardHeader>
          <CardContent>
            <ErrorState onRetry={() => undefined} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Responsive dialog</CardTitle>
          <CardDescription>
            Opens as a dialog on desktop and a bottom drawer on phones.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="outline" onClick={() => setDialogOpen(true)}>
            Open responsive dialog
          </Button>
        </CardContent>
      </Card>

      <ResponsiveDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title="Example dialog"
        description="The same content works in a dialog and a drawer."
        footer={
          <Button variant="outline" onClick={() => setDialogOpen(false)}>
            Close
          </Button>
        }
      >
        <p className="text-sm">
          Content scrolls inside the dialog on short screens.
        </p>
      </ResponsiveDialog>
    </>
  )
}

export { KitchenSink }
