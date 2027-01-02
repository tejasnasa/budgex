import type { Metadata } from "next"
import Image from "next/image"
import Link from "next/link"
import {
  RiBarChart2Line,
  RiCalendarCheckLine,
  RiChat3Line,
  RiFileUploadLine,
  RiFlag2Line,
  RiGroupLine,
  RiLock2Line,
  RiPieChart2Line,
  RiShieldCheckLine,
  RiSmartphoneLine,
} from "@remixicon/react"

import { BrandMark, BrandWordmark } from "@/components/brand"
import { Stamp } from "@/components/stamp"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"

export const metadata: Metadata = {
  title: "Budgex — a clear personal finance ledger",
  description:
    "Track spending, plan budgets and bills, grow savings goals and ask questions about your money in plain language. Works offline and keeps your data private.",
}

const features = [
  {
    title: "One honest dashboard",
    description:
      "See what is safe to spend, where this month went and what is coming next without stitching together spreadsheets.",
    icon: RiPieChart2Line,
  },
  {
    title: "Budgets that flex with real life",
    description:
      "Set monthly limits, roll over what you did not spend and get a nudge before a category goes over.",
    icon: RiBarChart2Line,
  },
  {
    title: "Bills and goals in view",
    description:
      "Track recurring bills, upcoming paydays and savings goals so the plan survives the month.",
    icon: RiCalendarCheckLine,
  },
  {
    title: "Ask Budgex, your ledger assistant",
    description:
      "Ask plain-language questions about totals, budgets and forecasts. The assistant reads your data; it never changes it without you.",
    icon: RiChat3Line,
  },
  {
    title: "Import the bank statement you already have",
    description:
      "Bring in CSV files, categorise in batches and let rules tidy the repeat entries.",
    icon: RiFileUploadLine,
  },
  {
    title: "Share without losing your privacy",
    description:
      "Keep a private personal ledger, then invite a partner or flatmate into a separate shared workspace with roles and clear balances.",
    icon: RiGroupLine,
  },
]

const steps = [
  {
    number: "01",
    title: "Create your ledger",
    description:
      "Sign up, pick your home currency and payday cycle, and start with a clean set of categories.",
  },
  {
    number: "02",
    title: "Record or import",
    description:
      "Add expenses in seconds, scan receipts or import a statement. Rules help with the repetitive part.",
  },
  {
    number: "03",
    title: "Plan the month",
    description:
      "Set budgets, reserve bills and watch goals fill up. Check the forecast before a big purchase.",
  },
]

function ProductScreen({
  darkSrc,
  lightSrc,
  alt,
  priority = false,
  width = 1440,
  height = 1280,
  className = "",
}: {
  darkSrc: string
  lightSrc: string
  alt: string
  priority?: boolean
  width?: number
  height?: number
  className?: string
}) {
  return (
    <div
      className={`overflow-hidden border-2 border-foreground/80 bg-card shadow-[6px_6px_0_var(--border)] ${className}`}
    >
      <div className="flex items-center gap-1.5 border-b border-border bg-muted/60 px-3 py-2">
        <span aria-hidden="true" className="size-2 bg-negative/70" />
        <span aria-hidden="true" className="size-2 bg-warning/70" />
        <span aria-hidden="true" className="size-2 bg-positive/70" />
        <span className="ml-2 font-mono text-[0.58rem] tracking-[0.12em] text-muted-foreground uppercase">
          Budgex · {alt}
        </span>
      </div>
      <Image
        src={lightSrc}
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        sizes="(max-width: 768px) 100vw, 60vw"
        className="h-auto w-full dark:hidden"
      />
      <Image
        src={darkSrc}
        alt={alt}
        width={width}
        height={height}
        priority={priority}
        sizes="(max-width: 768px) 100vw, 60vw"
        className="hidden h-auto w-full dark:block"
      />
    </div>
  )
}

export default function Page() {
  return (
    <div className="min-h-svh">
      <header className="sticky top-0 z-40 border-b border-border bg-background/95 supports-backdrop-filter:backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark />
            <BrandWordmark />
          </Link>
          <nav
            aria-label="Landing"
            className="flex items-center gap-1 sm:gap-2"
          >
            <a
              href="#features"
              className="hidden px-3 py-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:inline-block"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hidden px-3 py-2 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:inline-block"
            >
              How it works
            </a>
            <ThemeToggle />
            <Button variant="ghost" size="sm" render={<Link href="/login" />}>
              Sign in
            </Button>
            <Button size="sm" render={<Link href="/signup" />}>
              Start free
            </Button>
          </nav>
        </div>
      </header>

      <main>
        <section className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:grid-cols-[1fr_1.05fr] lg:items-center">
          <div className="flex flex-col items-start gap-6">
            <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
              Statement sheet · Personal finance ledger
            </p>
            <h1 className="font-display text-5xl leading-[0.9] tracking-[-0.02em] text-balance sm:text-6xl lg:text-7xl">
              Know where your money goes.
              <span aria-hidden="true" className="text-accent-text">
                .
              </span>
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
              Budgex is a calm, plain-spoken ledger for everyday money. Record
              spending, plan budgets and bills, grow savings goals and ask
              questions about your own numbers — with no spreadsheet upkeep.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <Button size="lg" render={<Link href="/signup" />}>
                Start your ledger
              </Button>
              <Button
                size="lg"
                variant="outline"
                render={<Link href="/login" />}
              >
                Sign in
              </Button>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <RiShieldCheckLine
                  aria-hidden="true"
                  className="size-4 text-positive"
                />
                Private workspaces
              </span>
              <span className="inline-flex items-center gap-1.5">
                <RiSmartphoneLine
                  aria-hidden="true"
                  className="size-4 text-positive"
                />
                Works on phone and desktop
              </span>
              <span className="inline-flex items-center gap-1.5">
                <RiLock2Line
                  aria-hidden="true"
                  className="size-4 text-positive"
                />
                Two-factor and passkey sign-in
              </span>
            </div>
          </div>

          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -top-4 -right-3 hidden h-full w-full border border-accent-text/40 sm:block"
            />
            <div className="relative">
              <ProductScreen
                darkSrc="/screens/dashboard-dark.png"
                lightSrc="/screens/dashboard-light.png"
                alt="Dashboard with monthly spending, safe-to-spend and category charts"
                priority
              />
              <div className="absolute -bottom-5 -left-4 hidden sm:block lg:-left-10">
                <Stamp tone="primary" rotate="left">
                  Real Budgex screens
                </Stamp>
              </div>
            </div>
          </div>
        </section>

        <section
          aria-label="At a glance"
          className="border-y border-border bg-card/60"
        >
          <div className="mx-auto grid w-full max-w-6xl grid-cols-2 divide-x divide-border px-4 sm:px-6 md:grid-cols-4">
            {[
              [
                "Fast entry",
                "Add an expense in seconds with keyboard shortcuts.",
              ],
              [
                "Installable",
                "Add Budgex to your home screen and open it like an app.",
              ],
              [
                "Private by default",
                "Your personal workspace is not visible to shared members.",
              ],
              [
                "No lock-in",
                "Export CSV or a full JSON backup whenever you want.",
              ],
            ].map(([title, text]) => (
              <div
                key={title}
                className="flex flex-col gap-1.5 px-2 py-6 sm:px-5"
              >
                <p className="font-heading text-sm font-semibold sm:text-base">
                  {title}
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  {text}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section
          id="features"
          className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 sm:py-24"
        >
          <div className="max-w-2xl">
            <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
              What is inside
            </p>
            <h2 className="mt-3 font-display text-4xl leading-none tracking-[-0.02em] sm:text-5xl">
              Everything for the monthly money conversation.
            </h2>
            <p className="mt-4 text-muted-foreground">
              Built as a ledger first: careful with amounts, clear about what is
              planned, and useful when you are standing at the till.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature) => {
              const Icon = feature.icon
              return (
                <article
                  key={feature.title}
                  className="flex flex-col gap-3 border border-border bg-card p-5 shadow-[3px_3px_0_var(--border)]"
                >
                  <span className="flex size-9 items-center justify-center border border-accent-text/30 bg-accent/60 text-accent-text">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <h3 className="font-heading text-lg font-semibold tracking-tight">
                    {feature.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {feature.description}
                  </p>
                </article>
              )
            })}
          </div>

          <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
            <ProductScreen
              darkSrc="/screens/transactions-dark.png"
              lightSrc="/screens/transactions-light.png"
              alt="Transactions register with filters and daily entries"
              height={1424}
            />
            <div className="flex flex-col gap-4">
              <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
                The register
              </p>
              <h2 className="font-display text-4xl leading-none tracking-[-0.02em]">
                A register that reads like a statement.
              </h2>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Search, filter by account or category, edit splits, attach a
                receipt and undo mistakes. Every change is checked on the server
                and amount totals stay exact in whole paise or cents.
              </p>
              <ul className="grid gap-2 text-sm text-muted-foreground">
                {[
                  "Split transactions across categories",
                  "Saved filters and bulk edits",
                  "Receipt attachments with strict type and size checks",
                  "Private-by-default amount visibility toggle",
                ].map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <RiFlag2Line
                      aria-hidden="true"
                      className="mt-0.5 size-4 shrink-0 text-positive"
                    />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          id="how-it-works"
          className="border-y border-border bg-card/60"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-16 sm:px-6 sm:py-24">
            <div className="max-w-2xl">
              <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
                How it works
              </p>
              <h2 className="mt-3 font-display text-4xl leading-none tracking-[-0.02em] sm:text-5xl">
                Value in the first five minutes.
              </h2>
            </div>
            <ol className="grid gap-6 md:grid-cols-3">
              {steps.map((step) => (
                <li
                  key={step.number}
                  className="flex flex-col gap-3 border-t-2 border-foreground/80 pt-4"
                >
                  <span className="font-mono text-xs tracking-[0.18em] text-accent-text">
                    {step.number}
                  </span>
                  <h3 className="font-heading text-xl font-semibold tracking-tight">
                    {step.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {step.description}
                  </p>
                </li>
              ))}
            </ol>
            <div className="flex flex-col items-start justify-between gap-5 border border-border bg-background p-6 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div className="hidden w-28 shrink-0 overflow-hidden border border-border sm:block">
                  <Image
                    src="/screens/dashboard-mobile-light.png"
                    alt="Budgex dashboard on a phone"
                    width={360}
                    height={2377}
                    sizes="112px"
                    className="h-auto w-full dark:hidden"
                  />
                  <Image
                    src="/screens/dashboard-mobile-dark.png"
                    alt="Budgex dashboard on a phone"
                    width={360}
                    height={2377}
                    sizes="112px"
                    className="hidden h-auto w-full dark:block"
                  />
                </div>
                <div>
                  <h3 className="font-heading text-xl font-semibold tracking-tight">
                    Start with a sample ledger if you are just looking.
                  </h3>
                  <p className="mt-1 max-w-xl text-sm text-muted-foreground">
                    New accounts can open a clearly marked demo workspace, then
                    delete it in one tap without touching their own records.
                  </p>
                </div>
              </div>
              <Button render={<Link href="/signup" />}>Open Budgex</Button>
            </div>
          </div>
        </section>

        <section className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-16 sm:px-6 sm:py-24 lg:grid-cols-2 lg:items-center">
          <div className="flex flex-col gap-4">
            <p className="font-mono text-[0.65rem] font-medium tracking-[0.22em] text-accent-text uppercase">
              Careful with your money data
            </p>
            <h2 className="font-display text-4xl leading-none tracking-[-0.02em] sm:text-5xl">
              Your ledger, locked to your account.
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Every read and write is scoped to a workspace you belong to and
              checked on the server. Sign-in supports email verification,
              password reset, two-factor codes and passkeys, with a device list
              you can revoke.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Button render={<Link href="/signup" />}>
                Create an account
              </Button>
              <Button variant="outline" render={<Link href="/login" />}>
                I already have one
              </Button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              [
                "Workspace isolation",
                "Members only see ledgers they were invited to.",
              ],
              [
                "Strict uploads",
                "Receipts are checked for real file signatures and a 5 MB cap.",
              ],
              [
                "Export first",
                "Download CSV or JSON before deleting your account.",
              ],
              [
                "AI is opt-in",
                "Turn Budgex AI off, or keep using the app when it is unavailable.",
              ],
            ].map(([title, text]) => (
              <div key={title} className="border border-border bg-card p-4">
                <RiShieldCheckLine
                  aria-hidden="true"
                  className="mb-2 size-5 text-positive"
                />
                <h3 className="font-heading text-base font-semibold">
                  {title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  {text}
                </p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-4 py-8 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <span>Budgex. MIT licensed, originally built by Tejas.</span>
          </div>
          <div className="flex flex-wrap gap-4">
            <Link
              href="/login"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Sign in
            </Link>
            <Link
              href="/signup"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Create account
            </Link>
            <a
              href="#features"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Features
            </a>
          </div>
        </div>
      </footer>
    </div>
  )
}
