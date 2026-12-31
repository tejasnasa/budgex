import { fileURLToPath } from "node:url"

import react from "@vitejs/plugin-react"
import { config as loadDotenv } from "dotenv"
import { defineConfig } from "vitest/config"

const rootDir = fileURLToPath(new URL(".", import.meta.url))

loadDotenv({
  path: fileURLToPath(new URL("../../.env", import.meta.url)),
  quiet: true,
})

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": rootDir,
    },
  },
  test: {
    environment: "node",
    testTimeout: 15_000,
    include: ["**/*.test.{ts,tsx}"],
    exclude: ["node_modules/**", ".next/**", "e2e/**"],
    setupFiles: ["./vitest.setup.ts"],
    coverage: {
      provider: "v8",
      include: ["server/**/*.ts", "lib/**/*.ts", "components/**/*.tsx"],
      exclude: ["**/*.test.{ts,tsx}", "**/*.d.ts"],
    },
  },
})
