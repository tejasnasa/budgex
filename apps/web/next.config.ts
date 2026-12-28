import { resolve } from "node:path"

import { config as loadDotenv } from "dotenv"
import type { NextConfig } from "next"

import { parseEnv } from "./server/env"

// The environment file lives once at the repository root and is shared by
// the web app, tests and tooling.
loadDotenv({ path: resolve(process.cwd(), "../../.env"), quiet: true })

// Fail at config load with a readable message instead of a confusing error later.
parseEnv(process.env)

const nextConfig: NextConfig = {
  transpilePackages: ["@budgex/core"],
}

export default nextConfig
