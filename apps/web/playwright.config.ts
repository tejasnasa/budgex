import { fileURLToPath } from "node:url"

import { defineConfig, devices } from "@playwright/test"
import { config as loadDotenv } from "dotenv"

loadDotenv({ path: new URL("../../.env", import.meta.url), quiet: true })

const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000"

// Browser tests must never send live mail or call a paid AI provider. Keep
// these keys present but empty so Next's root .env loader cannot re-populate
// them while starting the production server.
process.env.RESEND_API_KEY = ""
process.env.DEEPSEEK_API_KEY = ""

if (
  !process.env.CI &&
  !/^postgres(ql)?:\/\/[^@]*@?(localhost|127\.0\.0\.1)[:/]/i.test(
    process.env.DATABASE_URL ?? ""
  ) &&
  !process.env.E2E_ALLOW_HOSTED_DATABASE
) {
  throw new Error(
    "E2E tests must use a local PostgreSQL DATABASE_URL. Set DATABASE_URL in your shell before running pnpm test:e2e."
  )
}

const outboxDir = fileURLToPath(new URL("./e2e/.outbox", import.meta.url))
const receiptsDir = fileURLToPath(new URL("./e2e/.receipts", import.meta.url))
process.env.EMAIL_OUTBOX_DIR = outboxDir
process.env.RECEIPTS_DIR = receiptsDir
process.env.RECEIPTS_STORAGE = "local"

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  use: {
    baseURL,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "setup",
      testMatch: /.*\.setup\.ts/,
    },
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
    {
      name: "webkit",
      use: { ...devices["Desktop Safari"] },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: "pnpm build && pnpm start",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 240_000,
    env: {
      ...process.env,
      PORT: "3000",
      EMAIL_OUTBOX_DIR: outboxDir,
      RECEIPTS_DIR: receiptsDir,
      RECEIPTS_STORAGE: "local",
      RESEND_API_KEY: "",
      DEEPSEEK_API_KEY: "",
    },
  },
})
