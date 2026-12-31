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
