"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  RiAddLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLogoutBoxRLine,
  RiMoreLine,
  RiSidebarFoldLine,
  RiSidebarUnfoldLine,
} from "@remixicon/react"
import { cn } from "cn"

import { authClient } from "@/lib/auth-client"

import { BrandMark, BrandWordmark } from "@/components/brand"
import { CommandPalette } from "@/components/command-palette"
import { usePrivacy } from "@/components/privacy-provider"
import { ThemeToggle } from "@/components/theme-toggle"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer"
import { TransactionFormDialog } from "@/features/ledger/transaction-form"
import type { AccountDto, CategoryDto, PayeeDto } from "@/features/ledger/types"
import {
  deleteDemoWorkspaceAction,
  switchWorkspaceAction,
} from "@/features/workspaces/actions"
import {
  MOBILE_BAR_PATHS,
  NAV_GROUPS,
  NAV_ITEMS,
  type NavItem,
} from "@/lib/navigation"

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function BrandLink({ compact = false }: { compact?: boolean }) {
  return (
    <Link
      prefetch={false}
      href="/dashboard"
      className="flex h-12 items-center gap-2.5 rounded-[2px] px-2 outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
    >
      <BrandMark />
      <BrandWordmark
        className={compact ? "sr-only" : "sm:sr-only lg:not-sr-only"}
      />
    </Link>
  )
}

function NavLink({
  item,
  pathname,
  compact,
}: {
  item: NavItem
  pathname: string
  compact: boolean
}) {
  const Icon = item.icon
  const active = isActive(pathname, item.href)

  return (
    <Link
      prefetch={false}
      href={item.href}
      aria-current={active ? "page" : undefined}
      title={item.label}
      className={cn(
        "relative flex h-9 items-center gap-3 rounded-[2px] px-3.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset",
        active
          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:bg-accent-text"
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
}: {
  label: string
  icon: React.ReactNode
  compact: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="flex h-9 items-center gap-3 rounded-[2px] px-3.5 text-sm font-medium text-sidebar-foreground/75 transition-colors outline-none hover:bg-sidebar-accent/60 hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset"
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

interface AppShellUser {
  name: string
  email: string
}

function userInitials(name: string, email: string): string {
  const source = name.trim() || email.trim()
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  const letters = parts.slice(0, 2).map((part) => part[0] ?? "")
  return (letters.join("") || "B").toUpperCase()
}

interface AppShellWorkspace {
  id: string
  name: string
  isDemo: boolean
}

interface AppShellLedgerData {
  accounts: AccountDto[]
  categories: CategoryDto[]
  payees: PayeeDto[]
  today: string
}

function WorkspaceSelect({
  current,
  workspaces,
  className,
}: {
  current: AppShellWorkspace
  workspaces: AppShellWorkspace[]
  className?: string
}) {
  const router = useRouter()
  const [pending, startTransition] = React.useTransition()
  const [error, setError] = React.useState<string | null>(null)

  function handleChange(event: React.ChangeEvent<HTMLSelectElement>) {
    const nextId = event.target.value
    if (nextId === current.id) return
    setError(null)
    startTransition(async () => {
      const result = await switchWorkspaceAction(nextId)
      if (!result.ok) {
        setError(result.error)
        return
      }
      router.push("/dashboard")
      router.refresh()
    })
  }

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label className="flex min-w-0 flex-col gap-1">
        <span className="sr-only">Active workspace</span>
        <select
          aria-label="Active workspace"
          value={current.id}
          onChange={handleChange}
          disabled={pending}
          className="h-8 w-full min-w-0 border border-sidebar-border bg-sidebar px-1.5 text-xs text-sidebar-foreground outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          {workspaces.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.name}
              {workspace.isDemo ? " (sample)" : ""}
            </option>
          ))}
        </select>
      </label>
      {error ? (
        <p role="alert" className="text-[0.65rem] text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  )
}

function AppShell({
  children,
  user,
  workspace,
  workspaces,
  ledger,
}: {
  children: React.ReactNode
  user: AppShellUser
  workspace: AppShellWorkspace
  workspaces: AppShellWorkspace[]
  ledger?: AppShellLedgerData
}) {
  const router = useRouter()
  const pathname = usePathname() ?? ""
  const { hidden, toggle } = usePrivacy()
  const [collapsed, setCollapsed] = React.useState(false)
  const [quickAddOpen, setQuickAddOpen] = React.useState(false)
  const [commandOpen, setCommandOpen] = React.useState(false)
  const [moreOpen, setMoreOpen] = React.useState(false)
  const [deleteDemoPending, startDeleteDemo] = React.useTransition()
  const [demoError, setDemoError] = React.useState<string | null>(null)
  const compact = collapsed

  React.useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return
      }
      if (event.key.toLowerCase() === "n") {
        event.preventDefault()
        setQuickAddOpen(true)
      }
    }
    window.addEventListener("keydown", handleShortcut)
    return () => window.removeEventListener("keydown", handleShortcut)
  }, [])

  const mobileItems = MOBILE_BAR_PATHS.map((href) =>
    NAV_ITEMS.find((item) => item.href === href)!
  )
  const privacyLabel = hidden ? "Show amounts" : "Hide amounts"
  const privacyIcon = hidden ? <RiEyeOffLine /> : <RiEyeLine />

  async function handleSignOut() {
    await authClient.signOut()
    router.push("/login")
    router.refresh()
  }

  function handleDeleteDemo() {
    setDemoError(null)
    startDeleteDemo(async () => {
      try {
        await deleteDemoWorkspaceAction()
      } catch (err) {
        setDemoError(
          err instanceof Error
            ? err.message
            : "Could not delete demo workspace."
        )
      }
    })
  }

  return (
    <div className="flex min-h-svh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-[2px] focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:ring-2 focus:ring-ring"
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
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-1 w-px bg-sidebar-border/70"
        />
        <div className="flex h-16 shrink-0 items-center border-b border-sidebar-border px-2">
          <BrandLink compact={compact} />
        </div>
        <div
          className={cn(
            "border-b border-sidebar-border px-2 py-2",
            compact ? "sr-only" : "sm:sr-only lg:not-sr-only"
          )}
        >
          <WorkspaceSelect current={workspace} workspaces={workspaces} />
        </div>

        <nav
          aria-label="Main"
          className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2 py-3"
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

          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="flex flex-col gap-1">
              <div
                className={cn(
                  compact ? "sr-only" : "sm:sr-only lg:not-sr-only"
                )}
              >
                <span className="block px-3.5 pt-2 pb-1 font-mono text-[0.55rem] font-medium tracking-[0.22em] text-sidebar-foreground/75 uppercase">
                  {group.label}
                </span>
              </div>
              {group.items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  pathname={pathname}
                  compact={compact}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="flex shrink-0 flex-col gap-1 border-t-[3px] border-double border-sidebar-foreground/25 p-2">
          <Link
            prefetch={false}
            href="/settings"
            title="Profile and settings"
            aria-current={isActive(pathname, "/settings") ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-[2px] px-1.5 py-1.5 outline-none hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset",
              isActive(pathname, "/settings") && "bg-sidebar-accent"
            )}
          >
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center border border-sidebar-border bg-sidebar-primary text-[0.65rem] font-semibold text-sidebar-primary-foreground"
            >
              {userInitials(user.name, user.email)}
            </span>
            <span
              className={cn(
                "min-w-0",
                compact ? "sr-only" : "sm:sr-only lg:not-sr-only"
              )}
            >
              <span className="block truncate text-sm font-medium">
                {user.name}
              </span>
              <span className="block truncate font-mono text-[0.58rem] text-sidebar-foreground/70">
                {user.email}
              </span>
            </span>
          </Link>
          <SidebarAction
            label="Sign out"
            icon={<RiLogoutBoxRLine />}
            compact={compact}
            onClick={handleSignOut}
          />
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
        <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-2 border-b-2 border-foreground/80 bg-background/95 px-4 sm:hidden">
          <Link
            prefetch={false}
            href="/dashboard"
            className="flex items-center gap-2.5 rounded-[2px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <BrandMark />
            <BrandWordmark />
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

        <section
          aria-label="Workspace switcher"
          className="flex items-center gap-2 border-b border-border bg-background px-4 py-2 sm:hidden"
        >
          <span className="shrink-0 font-mono text-[0.58rem] tracking-[0.12em] text-muted-foreground uppercase">
            Workspace
          </span>
          <WorkspaceSelect
            current={workspace}
            workspaces={workspaces}
            className="min-w-0 flex-1"
          />
        </section>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-6xl min-w-0 flex-1 flex-col gap-6 px-4 py-6 pb-24 outline-none sm:px-6 sm:py-8 sm:pb-10"
        >
          {workspace.isDemo ? (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 border border-warning/50 bg-warning/10 px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <p className="font-medium">Sample ledger — demo data</p>
                <p className="text-xs text-muted-foreground">
                  These are sample records, separate from your personal
                  workspace.
                </p>
                {demoError ? (
                  <p role="alert" className="text-xs text-destructive">
                    {demoError}
                  </p>
                ) : null}
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={deleteDemoPending}
                onClick={handleDeleteDemo}
              >
                {deleteDemoPending ? "Deleting..." : "Delete demo workspace"}
              </Button>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t-2 border-foreground/80 bg-card/95 pb-[env(safe-area-inset-bottom)] supports-backdrop-filter:backdrop-blur sm:hidden"
      >
        {mobileItems.slice(0, 2).map((item) => {
          const Icon = item.icon
          const active = isActive(pathname, item.href)
          const label = item.href === "/dashboard" ? "Home" : item.label
          return (
            <Link
              key={item.href}
              prefetch={false}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 font-mono text-[0.56rem] font-medium tracking-[0.04em] uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                active
                  ? "text-accent-text before:absolute before:inset-x-3 before:top-0 before:h-[3px] before:bg-accent-text"
                  : "text-muted-foreground"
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
              prefetch={false}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 font-mono text-[0.56rem] font-medium tracking-[0.04em] uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                active
                  ? "text-accent-text before:absolute before:inset-x-3 before:top-0 before:h-[3px] before:bg-accent-text"
                  : "text-muted-foreground"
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
          className="relative flex flex-col items-center justify-center gap-1 font-mono text-[0.56rem] font-medium tracking-[0.04em] text-muted-foreground uppercase outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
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
                  prefetch={false}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-11 items-center gap-3 border-l-[3px] px-3 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                    active
                      ? "border-accent-text bg-secondary text-foreground"
                      : "border-transparent hover:bg-secondary/60"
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

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        onQuickAdd={() => setQuickAddOpen(true)}
      />

      <TransactionFormDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        accounts={ledger?.accounts ?? []}
        categories={ledger?.categories ?? []}
        payees={ledger?.payees ?? []}
        today={ledger?.today ?? new Date().toISOString().slice(0, 10)}
        onSaved={() => router.refresh()}
      />
    </div>
  )
}

export { AppShell }
