"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { RiAddLine, RiEyeLine, RiEyeOffLine } from "@remixicon/react"

import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command"
import { usePrivacy } from "@/components/privacy-provider"
import { NAV_ITEMS } from "@/lib/navigation"

interface CommandPaletteProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onQuickAdd: () => void
}

export function CommandPalette({
  open,
  onOpenChange,
  onQuickAdd,
}: CommandPaletteProps) {
  const router = useRouter()
  const { hidden, toggle } = usePrivacy()

  React.useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault()
        onOpenChange(!open)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [open, onOpenChange])

  function run(action: () => void) {
    onOpenChange(false)
    action()
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Command palette"
      description="Jump to any page or action in Budgex."
    >
      <CommandInput placeholder="Type a command or search pages..." />
      <CommandList>
        <CommandEmpty>No matching commands.</CommandEmpty>
        <CommandGroup heading="Actions">
          <CommandItem onSelect={() => run(onQuickAdd)}>
            <RiAddLine aria-hidden="true" />
            <span>Add transaction</span>
            <CommandShortcut>N</CommandShortcut>
          </CommandItem>
          <CommandItem onSelect={() => run(toggle)}>
            {hidden ? (
              <RiEyeLine aria-hidden="true" />
            ) : (
              <RiEyeOffLine aria-hidden="true" />
            )}
            <span>{hidden ? "Show amounts" : "Hide amounts"}</span>
          </CommandItem>
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Navigate">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            return (
              <CommandItem
                key={item.href}
                onSelect={() => run(() => router.push(item.href))}
              >
                <Icon aria-hidden="true" />
                <span>{item.label}</span>
              </CommandItem>
            )
          })}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}
