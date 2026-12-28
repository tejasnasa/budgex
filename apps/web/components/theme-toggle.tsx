"use client"

import * as React from "react"
import { RiComputerLine, RiMoonLine, RiSunLine } from "@remixicon/react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import { useMounted } from "@/hooks/use-mounted"

function ThemeToggle() {
  const { theme, setTheme } = useTheme()
  const mounted = useMounted()

  const current = mounted ? (theme ?? "system") : "system"
  const Icon =
    current === "light"
      ? RiSunLine
      : current === "dark"
        ? RiMoonLine
        : RiComputerLine

  function cycle() {
    const next =
      current === "system" ? "light" : current === "light" ? "dark" : "system"
    setTheme(next)
  }

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={cycle}
      aria-label="Change theme"
      title={`Theme: ${current}`}
    >
      <Icon aria-hidden="true" />
    </Button>
  )
}

export { ThemeToggle }
