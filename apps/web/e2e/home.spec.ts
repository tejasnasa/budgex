import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"

const WIDTHS = [360, 768, 1440]

for (const width of WIDTHS) {
  test(`home page loads cleanly at ${width}px`, async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width, height: width < 640 ? 800 : 1000 },
    })
    const page = await context.newPage()
    const consoleErrors: string[] = []

    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text())
    })
    page.on("pageerror", (error) => consoleErrors.push(error.message))

    await page.goto("/", { waitUntil: "networkidle" })

    await expect(page.getByRole("heading", { level: 1 })).toBeVisible()
    expect(consoleErrors).toEqual([])

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth
    )
    expect(overflow).toBeLessThanOrEqual(1)

    await context.close()
  })
}

test("home page has no accessibility violations", async ({ page }) => {
  await page.goto("/", { waitUntil: "networkidle" })

  const results = await new AxeBuilder({ page }).analyze()

  expect(results.violations).toEqual([])
})
