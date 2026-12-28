"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  RiAddLine,
  RiEyeLine,
  RiEyeOffLine,
  RiMoreLine,
  RiSidebarFoldLine,
  RiSidebarUnfoldLine,
} from "@remixicon/react"
import { cn } from "cn"

import { AmountInput } from "@/components/amount-input"
import { usePrivacy } from "@/components/privacy-provider"
import { ResponsiveDialog } from "@/components/responsive-dialog"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { Label } from "@/components/ui/label"
import { MOBILE_BAR_PATHS, NAV_ITEMS, type NavItem } from "@/lib/navigation"

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function BrandLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      href="/dashboard"
      className="flex h-12 items-center gap-2.5 rounded-lg px-2 text-base font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden="true"
        className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary font-heading text-sm font-semibold text-sidebar-primary-foreground"
      >
        B
      </span>
      <span className={cn(compact ? "sr-only" : "sm:sr-only lg:not-sr-only")}>
        Budgex
      </span>
    </Link>
  )
}

function NavLink({
  item,
  pathname,
  compact,
  onNavigate,
}: {
  item: NavItem
  pathname: string
  compact: boolean
  onNavigate?: () => void
}) {
  const Icon = item.icon
  const active = isActive(pathname, item.href)

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={item.label}
      onClick={onNavigate}
      className={cn(
        "flex h-9 items-center gap-3 rounded-lg px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
        active
          ? "bg-sidebar-accent text-sidebar-accent-foreground"
          : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
      )}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <span
        className={cn(
          "truncate",
          compact ? "sr-only" : "sm:sr-only lg:not-sr-only"
        )}
      >
        {item.label}
      </span>
    </Link>
  )
}

function SidebarAction({
  label,
  icon,
  compact,
  onClick,
  controls,
  expanded,
}: {
  label: string
  icon: React.ReactNode
  compact: boolean
  onClick: () => void
  controls?: string
  expanded?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-controls={controls}
      aria-expanded={expanded}
      title={label}
      className="flex h-9 items-center gap-3 rounded-lg px-3.5 text-sm font-medium text-sidebar-foreground/75 transition-colors outline-none hover:bg-sidebar-accent/60 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span
        aria-hidden="true"
        className="flex size-5 shrink-0 items-center justify-center [&_svg]:size-5"
      >
        {icon}
      </span>
      <span
        className={cn(
          "truncate",
          compact ? "sr-only" : "sm:sr-only lg:not-sr-only"
        )}
      >
        {label}
      </span>
    </button>
  )
}

function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? ""
  const { hidden, toggle } = usePrivacy()
  const [collapsed, setCollapsed] = React.useState(false)
  const [quickAddOpen, setQuickAddOpen] = React.useState(false)
  const [moreOpen, setMoreOpen] = React.useState(false)
  const [quickAddAmount, setQuickAddAmount] = React.useState<number | null>(
    null
  )
  const compact = collapsed

  const mobileItems = MOBILE_BAR_PATHS.map((href) =>
    NAV_ITEMS.find((item) => item.href === href)!
  )
  const privacyLabel = hidden ? "Show amounts" : "Hide amounts"
  const privacyIcon = hidden ? <RiEyeOffLine /> : <RiEyeLine />

  return (
    <div className="flex min-h-svh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-lg focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>

      <aside
        aria-label="Sections"
        className={cn(
          "sticky top-0 hidden h-svh shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 sm:flex",
          compact ? "w-16" : "w-16 lg:w-60"
        )}
      >
        <div className="flex h-14 items-center px-2">
          <BrandLink compact={compact} />
        </div>

        <nav
          aria-label="Main"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-2"
        >
          <Button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            aria-label="Add transaction"
            title="Add transaction"
            className="mb-2 h-9 justify-start gap-3 px-3.5"
          >
            <RiAddLine aria-hidden="true" className="size-5 shrink-0" />
            <span
              className={cn(
                "truncate",
                compact ? "sr-only" : "sm:sr-only lg:not-sr-only"
              )}
            >
              Add transaction
            </span>
          </Button>
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.href}
              item={item}
              pathname={pathname}
              compact={compact}
            />
          ))}
        </nav>

        <div className="flex flex-col gap-1 border-t border-sidebar-border p-2">
          <SidebarAction
            label={privacyLabel}
            icon={privacyIcon}
            compact={compact}
            onClick={toggle}
          />
          <div className="flex items-center gap-1 px-1">
            <ThemeToggle />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setCollapsed((value) => !value)}
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              className="hidden lg:inline-flex"
            >
              {collapsed ? (
                <RiSidebarUnfoldLine aria-hidden="true" />
              ) : (
                <RiSidebarFoldLine aria-hidden="true" />
              )}
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b bg-background/90 px-4 supports-backdrop-filter:backdrop-blur sm:hidden">
          <Link
            href="/dashboard"
            className="flex items-center gap-2 rounded-lg text-base font-semibold tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span
              aria-hidden="true"
              className="flex size-7 items-center justify-center rounded-lg bg-primary font-heading text-sm font-semibold text-primary-foreground"
            >
              B
            </span>
            Budgex
          </Link>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={toggle}
              aria-label={privacyLabel}
              title={privacyLabel}
            >
              {privacyIcon}
            </Button>
            <ThemeToggle />
          </div>
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col gap-6 px-4 py-5 pb-24 outline-none sm:px-6 sm:py-6 sm:pb-8"
        >
          {children}
        </main>
      </div>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] supports-backdrop-filter:backdrop-blur sm:hidden"
      >
        {mobileItems.slice(0, 2).map((item) => {
          const Icon = item.icon
          const active = isActive(pathname, item.href)
          const label = item.href === "/dashboard" ? "Home" : item.label
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                active ? "text-accent-text" : "text-muted-foreground"
              )}
            >
              <Icon aria-hidden="true" className="size-5" />
              {label}
            </Link>
          )
        })}

        <div className="flex items-center justify-center">
          <Button
            type="button"
            size="icon-lg"
            onClick={() => setQuickAddOpen(true)}
            aria-label="Add transaction"
            className="size-11 rounded-full"
          >
            <RiAddLine aria-hidden="true" className="size-5" />
          </Button>
        </div>

        {mobileItems.slice(2).map((item) => {
          const Icon = item.icon
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                active ? "text-accent-text" : "text-muted-foreground"
              )}
            >
              <Icon aria-hidden="true" className="size-5" />
              {item.label}
            </Link>
          )
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-label="More sections"
          aria-controls="more-sections"
          aria-expanded={moreOpen}
          className="flex flex-col items-center justify-center gap-0.5 text-[0.7rem] font-medium text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          <RiMoreLine aria-hidden="true" className="size-5" />
          More
        </button>
      </nav>

      <Drawer open={moreOpen} onOpenChange={setMoreOpen} showSwipeHandle>
        <DrawerContent id="more-sections">
          <DrawerHeader>
            <DrawerTitle>All sections</DrawerTitle>
            <DrawerDescription>Jump to any part of Budgex.</DrawerDescription>
          </DrawerHeader>
          <nav
            aria-label="All sections"
            className="grid grid-cols-2 gap-1 overflow-y-auto p-4"
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon
              const active = isActive(pathname, item.href)
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "bg-accent text-accent-foreground"
                      : "hover:bg-muted"
                  )}
                >
                  <Icon aria-hidden="true" className="size-5 shrink-0" />
                  {item.label}
                </Link>
              )
            })}
          </nav>
        </DrawerContent>
      </Drawer>

      <ResponsiveDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        title="Add transaction"
        description="Preview of quick add. Saving turns on once accounts and sync are wired."
        footer={
          <Button
            type="button"
            variant="outline"
            onClick={() => setQuickAddOpen(false)}
          >
            Close
          </Button>
        }
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="quick-add-amount">Amount</Label>
          <AmountInput
            id="quick-add-amount"
            value={quickAddAmount}
            onValueChange={setQuickAddAmount}
            currency="INR"
            placeholder="0.00"
          />
          <p className="text-xs text-muted-foreground">
            {quickAddAmount === null
              ? "Type or paste an amount to preview parsing."
              : "Amount parsed. Nothing is saved in this preview."}
          </p>
        </div>
      </ResponsiveDialog>
    </div>
  )
}

export { AppShell }
