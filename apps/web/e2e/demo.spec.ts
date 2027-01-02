import { expect, test } from "@playwright/test"

import { signIn } from "./helpers"

test("demo workspace is clearly marked, separate and removable in one step", async ({
  page,
}) => {
  await signIn(page)
  await page.goto("/onboarding", { waitUntil: "networkidle" })
  await page.getByRole("button", { name: "Explore with demo data" }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  const demoBanner = page
    .getByRole("status")
    .filter({ hasText: "Sample ledger" })
  await expect(demoBanner).toBeVisible()
  const workspaceSelect = page
    .getByLabel("Active workspace")
    .filter({ visible: true })
  const selectedName = await workspaceSelect
    .locator("option:checked")
    .textContent()
  expect(selectedName).toContain("Sample ledger")

  await page.getByRole("button", { name: "Delete demo workspace" }).click()
  await expect(demoBanner).toHaveCount(0)
  await expect(page).toHaveURL(/\/dashboard$/)
  const fallbackName = await workspaceSelect
    .locator("option:checked")
    .textContent()
  expect(fallbackName).not.toContain("Sample ledger")
})
