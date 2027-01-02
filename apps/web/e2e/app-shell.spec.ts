import { mkdirSync } from "node:fs"
import { dirname } from "node:path"
import { fileURLToPath } from "node:url"

import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

import { AUTH_FILE } from "./helpers"

const SECTIONS = [
  ["Dashboard", "/dashboard"],
  ["Transactions", "/transactions"],
  ["Accounts", "/accounts"],
  ["Budgets", "/budgets"],
  ["Goals", "/goals"],
  ["Bills", "/bills"],
  ["Debts", "/debts"],
  ["Reports", "/reports"],
  ["Ask", "/ask"],
  ["Import", "/import"],
  ["Shared", "/shared"],
  ["Settings", "/settings"],
] as const

test.use({ storageState: AUTH_FILE })

test.describe("desktop shell", () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard")
  })

  test("every section is reachable with the keyboard alone", async ({
    page,
  }) => {
    const nav = page.getByRole("navigation", { name: "Main" })

    for (const [label, href] of SECTIONS) {
      const link = nav.getByRole("link", { name: label, exact: true })
      await link.focus()
      await expect(link).toBeFocused()
      await page.keyboard.press("Enter")

      await expect(page).toHaveURL(new RegExp(`${href}$`))
      await expect(
        page.getByRole("heading", { level: 1, name: label, exact: true })
      ).toBeVisible()
      await expect(link).toHaveAttribute("aria-current", "page")
    }

    await expect(
      nav.getByRole("link", { name: "Dashboard", exact: true })
    ).toBeVisible()
  })

  test("the sidebar collapses and expands", async ({ page }) => {
    const aside = page.getByRole("complementary", { name: "Sections" })

    const width = async () => (await aside.boundingBox())?.width ?? 0

    await expect.poll(width).toBeGreaterThan(220)
    await page.getByRole("button", { name: "Collapse sidebar" }).click()
    await expect.poll(width).toBeLessThan(80)

    await page.getByRole("button", { name: "Expand sidebar" }).click()
    await expect.poll(width).toBeGreaterThan(220)
  })

  test("privacy mode hides every amount on the dashboard", async ({ page }) => {
    await page.goto("/dashboard")
    const amountLocator = page
      .locator("main")
      .getByText(/₹[\d,]+(?:\.\d{2})?/)
      .first()
    await expect(amountLocator).toBeVisible()
    const visibleAmount = (await amountLocator.textContent())?.trim() ?? ""
    expect(visibleAmount.length).toBeGreaterThan(1)

    await page
      .getByRole("complementary", { name: "Sections" })
      .getByRole("button", { name: "Hide amounts" })
      .click()

    await expect(
      page.locator("main").getByText(/₹[\d,]+(?:\.\d{2})?/)
    ).toHaveCount(0)
    await expect(page.getByText("Amount hidden").first()).toBeAttached()

    await page
      .getByRole("complementary", { name: "Sections" })
      .getByRole("button", { name: "Show amounts" })
      .click()
    await expect(amountLocator).toBeVisible()
  })
})

test.describe("phone shell", () => {
  test.use({ viewport: { width: 360, height: 800 } })

  test.beforeEach(async ({ page }) => {
    await page.goto("/dashboard")
  })

  test("the bottom bar covers navigation and quick add", async ({ page }) => {
    const bar = page.getByRole("navigation", { name: "Primary" })

    await bar.getByRole("link", { name: "Transactions" }).click()
    await expect(page).toHaveURL(/\/transactions$/)
    await expect(
      page.getByRole("heading", { level: 1, name: "Transactions" })
    ).toBeVisible()

    await bar.getByRole("link", { name: "Budgets" }).click()
    await expect(page).toHaveURL(/\/budgets$/)

    await bar.getByRole("button", { name: "Add transaction" }).click()
    await expect(
      page.getByRole("heading", { name: "Add transaction" })
    ).toBeVisible()
    await page.getByLabel("Amount", { exact: true }).fill("1,234.50")
    await page.getByRole("button", { name: "Cancel" }).click()
    await expect(
      page.getByRole("heading", { name: "Add transaction" })
    ).toHaveCount(0)

    await bar.getByRole("button", { name: "More sections" }).click()
    const all = page.getByRole("navigation", { name: "All sections" })
    await expect(all).toBeVisible()
    await all.getByRole("link", { name: "Goals" }).click()
    await expect(page).toHaveURL(/\/goals$/)
    await expect(
      page.getByRole("heading", { level: 1, name: "Goals" })
    ).toBeVisible()

    await bar.getByRole("link", { name: "Home" }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
  })

  test("no screen scrolls sideways at 360px", async ({ page }) => {
    for (const [, href] of SECTIONS) {
      await page.goto(href, { waitUntil: "networkidle" })
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
      )
      expect(overflow, `${href} horizontal overflow`).toBeLessThanOrEqual(1)
    }
  })
})

test.describe("screens, themes and accessibility", () => {
  test("transactions filters work on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await page.goto("/transactions", { waitUntil: "networkidle" })
    await expect(page.getByText(/transactions · net/)).toBeVisible()

    await page.getByLabel("Search").fill("nothing matches this")
    await page.getByRole("button", { name: "Apply", exact: true }).click()
    await expect(page.getByText("No transactions match")).toBeVisible()
    await page.getByRole("button", { name: "Clear filters" }).first().click()
    await expect(page.getByText(/transactions · net/)).toBeVisible()
  })

  test("reduced motion turns off the page transition", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" })
    await page.goto("/dashboard")
    const animation = await page
      .locator(".page-enter")
      .evaluate((element) => getComputedStyle(element).animationName)
    expect(animation).toBe("none")
  })

  for (const theme of ["light", "dark"] as const) {
    test(`dashboard and transactions pass axe in ${theme} theme`, async ({
      browser,
    }) => {
      for (const width of [360, 1440]) {
        const context = await browser.newContext({
          viewport: { width, height: width < 640 ? 800 : 1000 },
          colorScheme: theme,
          storageState: AUTH_FILE,
        })
        const page = await context.newPage()

        for (const href of ["/dashboard", "/transactions"]) {
          await page.goto(href, { waitUntil: "networkidle" })
          const results = await new AxeBuilder({ page }).analyze()
          expect(
            results.violations,
            `${href} in ${theme} at ${width}px`
          ).toEqual([])
        }

        await context.close()
      }
    })
  }

  test("saves screenshots at three widths in both themes", async ({
    browser,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "Screenshots are captured in Chromium."
    )
    test.setTimeout(180_000)
    const widths = [360, 768, 1440]

    for (const theme of ["light", "dark"] as const) {
      for (const width of widths) {
        const context = await browser.newContext({
          viewport: { width, height: width < 640 ? 800 : 1000 },
          colorScheme: theme,
          storageState: AUTH_FILE,
        })
        const page = await context.newPage()

        for (const name of ["dashboard", "transactions"]) {
          const baseHeight = width < 640 ? 800 : 1000
          await page.setViewportSize({ width, height: baseHeight })
          await page.goto(`/${name}`, { waitUntil: "networkidle" })
          if (theme === "dark") {
            await expect(page.locator("html")).toHaveClass(/dark/)
          }
          // Grow the viewport to the page height so fixed bars sit at the
          // bottom of full-page captures instead of across the content.
          const height = await page.evaluate(
            () => document.documentElement.scrollHeight
          )
          await page.setViewportSize({
            width,
            height: Math.max(baseHeight, height),
          })
          const screenshotPath = fileURLToPath(
            new URL(
              `./screenshots/${name}-${width}-${theme}.png`,
              import.meta.url
            )
          )
          mkdirSync(dirname(screenshotPath), { recursive: true })
          await page.screenshot({
            path: screenshotPath,
            animations: "disabled",
          })
        }

        await context.close()
      }
    }
  })
})
