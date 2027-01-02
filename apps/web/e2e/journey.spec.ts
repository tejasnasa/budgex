import { readFileSync } from "node:fs"

import { expect, test } from "@playwright/test"

import { findOutboxLink } from "./helpers"

test("whole journey: sign up, onboard, add, budget, import, ask, export, delete", async ({
  page,
}, testInfo) => {
  test.setTimeout(180_000)
  const email = `journey-${testInfo.project.name}-${Date.now()}@example.com`
  const password = "JourneyPass!2026"

  await page.goto("/signup")
  await page.getByLabel("Name").fill("Journey User")
  await page.getByLabel("Email").fill(email)
  await page.getByLabel("Password").fill(password)
  await page.getByRole("button", { name: "Create account" }).click()
  await expect(page).toHaveURL(/\/verify\?email=/)

  let verifyUrl: string | null = null
  await expect
    .poll(() => {
      verifyUrl = findOutboxLink(email)
      return verifyUrl
    })
    .toContain("/api/auth/verify-email")

  await page.goto(verifyUrl!)
  await expect(page).toHaveURL(/\/onboarding$/)

  await page.getByLabel("Workspace name").fill("Journey ledger")
  await page.getByLabel("Home currency").selectOption("INR")
  await page.getByRole("button", { name: "Finish setup" }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(
    page.getByRole("heading", { level: 1, name: "Dashboard" })
  ).toBeVisible()

  await page.goto("/transactions", { waitUntil: "networkidle" })
  await page
    .getByRole("button", { name: /Add transaction/i })
    .first()
    .click()
  const dialog = page.getByRole("dialog", { name: "Add transaction" })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel("Amount", { exact: true }).fill("500")
  await dialog
    .getByLabel("Category", { exact: true })
    .selectOption({ label: "Food" })
  await dialog.getByLabel("Payee").fill("Journey Cafe")
  await dialog.getByLabel("Note").fill("Team lunch")
  await dialog.getByRole("button", { name: "Save transaction" }).click()
  await expect(page.getByText("Journey Cafe").first()).toBeVisible()

  await page.goto("/budgets", { waitUntil: "networkidle" })
  await page.getByRole("button", { name: "Set limit" }).first().click()
  await page.getByLabel("Monthly limit for Food", { exact: true }).fill("1000")
  await page.getByRole("button", { name: "Save", exact: true }).click()
  await expect(page.getByText("Spent").first()).toBeVisible()

  await page.goto("/import", { waitUntil: "networkidle" })
  await page.getByLabel("CSV file").setInputFiles({
    name: "journey.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Date,Amount,Payee,Note\n2027-01-01,-1200,Journey Mart,Weekly shop\n"
    ),
  })
  await page.getByRole("button", { name: "Import statement" }).click()
  await expect(page.getByRole("status")).toContainText("Imported 1 row", {
    timeout: 15_000,
  })

  await page.goto("/ask", { waitUntil: "networkidle" })
  await page
    .getByLabel("Ask Budgex question")
    .fill("How did I spend over the last 30 days?")
  await page.getByRole("button", { name: "Ask", exact: true }).click()
  await expect(page.getByText(/Over the last 30 days/)).toBeVisible({
    timeout: 15_000,
  })

  await page.goto("/settings", { waitUntil: "networkidle" })
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Export CSV", exact: true }).click(),
  ])
  expect(download.suggestedFilename()).toContain(".csv")
  const downloadPath = await download.path()
  expect(downloadPath).toBeTruthy()
  expect(readFileSync(downloadPath!, "utf8")).toContain("Journey Cafe")

  await page
    .getByLabel("Type DELETE to confirm account deletion")
    .fill("DELETE")
  await page.getByRole("button", { name: "Delete my account" }).click()
  await expect(page).toHaveURL(/\/$/)
  await page.goto("/dashboard")
  await expect(page).toHaveURL(/\/login\?next=/)
})
