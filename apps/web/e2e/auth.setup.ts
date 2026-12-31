import { mkdirSync } from "node:fs"
import { dirname } from "node:path"

import { expect, test as setup } from "@playwright/test"

import { AUTH_FILE, DEMO_EMAIL, DEMO_PASSWORD } from "./helpers"

setup("authenticate demo user once", async ({ page }) => {
  mkdirSync(dirname(AUTH_FILE), { recursive: true })
  await page.goto("/login")
  await page.getByLabel("Email", { exact: true }).fill(DEMO_EMAIL)
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.context().storageState({ path: AUTH_FILE })
})
