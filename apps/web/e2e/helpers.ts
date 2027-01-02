import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"

import { expect, type Page } from "@playwright/test"

export const AUTH_FILE = "e2e/.auth/demo.json"
export const DEMO_EMAIL = "demo@example.com"
export const DEMO_PASSWORD = "BudgexDemo!2026"

export async function signIn(
  page: Page,
  email = DEMO_EMAIL,
  password = DEMO_PASSWORD
) {
  await page.goto("/login")
  await page.getByLabel("Email", { exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

interface OutboxMessage {
  to: string
  text?: string
  html?: string
}

export function findOutboxLink(email: string): string | null {
  const directory = process.env.EMAIL_OUTBOX_DIR
  if (!directory) return null
  let files: string[] = []
  try {
    files = readdirSync(directory).filter((name) => name.endsWith(".json"))
  } catch {
    return null
  }
  files.sort().reverse()
  for (const file of files) {
    try {
      const message = JSON.parse(
        readFileSync(join(directory, file), "utf8")
      ) as OutboxMessage
      if (message.to.toLowerCase() !== email.toLowerCase()) continue
      const content = `${message.text ?? ""}\n${message.html ?? ""}`.replaceAll(
        "&amp;",
        "&"
      )
      const match = content.match(/https?:\/\/[^\s"'<>]+/)
      if (match) return match[0].replace(/[),.]+$/, "")
    } catch {
      // Ignore partially written files and keep checking.
    }
  }
  return null
}
