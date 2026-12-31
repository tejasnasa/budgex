import { execFileSync } from "node:child_process"
import { fileURLToPath } from "node:url"

export default async function globalSetup() {
  const cwd = fileURLToPath(new URL("..", import.meta.url))
  execFileSync("pnpm", ["db:setup"], {
    cwd,
    env: process.env,
    stdio: "inherit",
    shell: process.platform === "win32",
  })
}
