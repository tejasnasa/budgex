import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

const css = readFileSync(
  fileURLToPath(new URL("../app/globals.css", import.meta.url)),
  "utf8"
)

type Oklch = [number, number, number]

function block(selector: ":root" | ".dark"): string {
  const start = css.indexOf(`${selector} {`)
  const end = css.indexOf("}", start)
  return css.slice(start, end)
}

function parseTokens(source: string): Record<string, Oklch> {
  const tokens: Record<string, Oklch> = {}
  for (const match of source.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) {
    const value = match[2].trim()
    const oklch = value.match(/^oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)$/)
    if (oklch) {
      tokens[match[1]] = [Number(oklch[1]), Number(oklch[2]), Number(oklch[3])]
    }
  }
  return tokens
}

function oklchToLinearRgb([l, c, h]: Oklch): [number, number, number] {
  const radians = (h * Math.PI) / 180
  const a = c * Math.cos(radians)
  const b = c * Math.sin(radians)
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b
  const s_ = l - 0.0894841775 * a - 1.291485548 * b
  const l3 = l_ ** 3
  const m3 = m_ ** 3
  const s3 = s_ ** 3
  const clamp = (value: number) => Math.min(1, Math.max(0, value))
  return [
    clamp(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    clamp(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    clamp(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  ]
}

function luminance(color: Oklch): number {
  const [r, g, b] = oklchToLinearRgb(color)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: Oklch, b: Oklch): number {
  const first = luminance(a)
  const second = luminance(b)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

const light = parseTokens(block(":root"))
const dark = parseTokens(block(".dark"))

const PAIRS: [string, string][] = [
  ["background", "foreground"],
  ["card", "card-foreground"],
  ["popover", "popover-foreground"],
  ["primary", "primary-foreground"],
  ["secondary", "secondary-foreground"],
  ["muted", "muted-foreground"],
  ["accent", "accent-foreground"],
  ["sidebar", "sidebar-foreground"],
  ["sidebar-primary", "sidebar-primary-foreground"],
  ["sidebar-accent", "sidebar-accent-foreground"],
  ["positive", "positive-foreground"],
  ["warning", "warning-foreground"],
  ["negative", "negative-foreground"],
  ["background", "positive"],
  ["background", "warning"],
  ["background", "negative"],
  ["background", "destructive"],
  ["background", "accent-text"],
  ["card", "accent-text"],
  ["card", "positive"],
  ["card", "warning"],
  ["card", "negative"],
]

for (let index = 1; index <= 12; index += 1) {
  PAIRS.push(["background", `category-${index}`])
}

describe.each([
  ["light", light],
  ["dark", dark],
])("%s theme contrast", (_name, tokens) => {
  it.each(PAIRS)("%s on %s meets WCAG AA", (background, foreground) => {
    const bg = tokens[background]
    const fg = tokens[foreground]
    expect(bg, `missing --${background}`).toBeDefined()
    expect(fg, `missing --${foreground}`).toBeDefined()
    expect(contrast(bg, fg)).toBeGreaterThanOrEqual(4.5)
  })
})
