import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const read = (path: string) =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8")

const componentsJson = JSON.parse(read("../components.json")) as {
  style: string
  tailwind: { baseColor: string; css: string; cssVariables: boolean }
  iconLibrary: string
}

const globalsCss = read("../app/globals.css")
const layout = read("../app/layout.tsx")

const BASE_TOKENS = [
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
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
  "input",
  "ring",
  "chart-1",
  "chart-2",
  "chart-3",
  "chart-4",
  "chart-5",
  "sidebar",
  "sidebar-foreground",
  "sidebar-primary",
  "sidebar-primary-foreground",
  "sidebar-accent",
  "sidebar-accent-foreground",
  "sidebar-border",
  "sidebar-ring",
]

function blockTokens(css: string, selector: ":root" | ".dark"): string[] {
  const start = css.indexOf(`${selector} {`)
  if (start === -1) return []
  const end = css.indexOf("}", start)
  const block = css.slice(start, end)
  return [...block.matchAll(/--([a-z0-9-]+)\s*:/g)].map((match) => match[1])
}

describe("preset configuration", () => {
  it("uses the ui-sdk component base", () => {
    expect(componentsJson.style).toMatch(/^ui-sdk/)
    expect(componentsJson.tailwind.baseColor).toBe("zinc")
    expect(componentsJson.tailwind.cssVariables).toBe(true)
    expect(componentsJson.iconLibrary).toBe("remixicon")
  })

  it("loads the preset fonts", () => {
    expect(layout).toContain("Geist_Mono")
    expect(layout).toContain("Instrument_Sans")
  })
})

describe("theme tokens", () => {
  it("defines every base token in light and dark mode", () => {
    const light = blockTokens(globalsCss, ":root")
    const dark = blockTokens(globalsCss, ".dark")

    for (const token of BASE_TOKENS) {
      expect(light, `light --${token}`).toContain(token)
      expect(dark, `dark --${token}`).toContain(token)
    }
  })

  it("overrides the same set of tokens in dark mode, plus the square radius", () => {
    const light = blockTokens(globalsCss, ":root").filter(
      (token) => token !== "radius"
    )
    const dark = blockTokens(globalsCss, ".dark")

    expect(new Set(dark)).toEqual(new Set(light))
    expect(globalsCss).toMatch(/--radius:\s*0\s*;/)
  })

  it("wires the tokens into Tailwind", () => {
    expect(globalsCss).toContain("@theme inline")
    expect(globalsCss).toContain("--color-background: var(--background)")
    expect(globalsCss).toContain("--color-primary: var(--primary)")
    expect(globalsCss).toMatch(/@custom-variant dark/)
  })

  it("defines status, accent text and twelve category tokens in both modes", () => {
    const added = [
      "positive",
      "positive-foreground",
      "warning",
      "warning-foreground",
      "negative",
      "negative-foreground",
      "accent-text",
      ...Array.from({ length: 12 }, (_, index) => `category-${index + 1}`),
    ]
    const lightTokens = blockTokens(globalsCss, ":root")
    const darkTokens = blockTokens(globalsCss, ".dark")

    for (const token of added) {
      expect(lightTokens, `light --${token}`).toContain(token)
      expect(darkTokens, `dark --${token}`).toContain(token)
      expect(globalsCss).toContain(`--color-${token}: var(--${token})`)
    }
  })

  it("keeps the ui-sdk layer first and respects reduced motion", () => {
    expect(globalsCss.trimStart().startsWith("@layer ui-sdk;")).toBe(true)
    expect(globalsCss).toContain(".page-enter")
    expect(globalsCss).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*\.page-enter[\s\S]*animation: none/
    )
  })
})
