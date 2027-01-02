import { expect, test } from "@playwright/test"

import { PROTECTED_PATHS } from "../lib/auth-routes"
import { signIn } from "./helpers"

test.describe("authentication screens", () => {
  test("every signed-in route redirects a logged-out visitor", async ({
    page,
  }) => {
    for (const path of PROTECTED_PATHS) {
      await page.goto(path)
      await expect(page).toHaveURL(/\/login\?next=/)
      await expect(
        page.getByRole("heading", { level: 1, name: "Sign in to Budgex" })
      ).toBeVisible()
    }
  })

  test("demo user signs in, opens settings, and signs out", async ({
    page,
  }) => {
    await signIn(page)
    await expect(
      page.getByRole("heading", { level: 1, name: "Dashboard" })
    ).toBeVisible()

    await page.goto("/settings")
    await expect(
      page.getByRole("heading", { level: 1, name: "Settings" })
    ).toBeVisible()
    await expect(page.getByText("This device")).toBeVisible()

    await page.getByRole("button", { name: "Sign out" }).first().click()
    await expect(page).toHaveURL(/\/login$/)

    await page.goto("/dashboard")
    await expect(page).toHaveURL(/\/login\?next=/)
  })

  test("login page has no accessibility violations", async ({ page }) => {
    const AxeBuilder = (await import("@axe-core/playwright")).default
    await page.goto("/login")
    const results = await new AxeBuilder({ page }).analyze()
    expect(results.violations).toEqual([])
  })
})
