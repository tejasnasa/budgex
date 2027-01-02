import { execFileSync } from "node:child_process"
import { mkdirSync, rmSync } from "node:fs"
import { fileURLToPath } from "node:url"

export default async function globalSetup() {
  const cwd = fileURLToPath(new URL("../", import.meta.url))
  const outboxDir = fileURLToPath(new URL("./.outbox", import.meta.url))
  const receiptsDir = fileURLToPath(new URL("./.receipts", import.meta.url))
  rmSync(outboxDir, { recursive: true, force: true })
  rmSync(receiptsDir, { recursive: true, force: true })
  mkdirSync(outboxDir, { recursive: true })
  mkdirSync(receiptsDir, { recursive: true })

  execFileSync("pnpm", ["db:setup"], {
    cwd,
    env: {
      ...process.env,
      EMAIL_OUTBOX_DIR: outboxDir,
      RECEIPTS_DIR: receiptsDir,
      RECEIPTS_STORAGE: "local",
    },
    stdio: "inherit",
    shell: process.platform === "win32",
  })
}
