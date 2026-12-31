import { resolve } from "node:path"

import { config as loadDotenv } from "dotenv"
import { defineConfig } from "prisma/config"

loadDotenv({ path: resolve(process.cwd(), "../../.env"), quiet: true })

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://budgex:budgex@localhost:5432/budgex",
  },
})
