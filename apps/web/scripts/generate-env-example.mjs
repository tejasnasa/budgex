import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { envSpec } from "../server/env-spec.mjs"
import { renderEnvExample } from "../server/env-example.mjs"

const rootDir = resolve(
  fileURLToPath(new URL(".", import.meta.url)),
  "../../.."
)
const target = resolve(rootDir, ".env.example")

writeFileSync(target, renderEnvExample(envSpec), "utf8")
console.log(`Wrote ${target}`)
