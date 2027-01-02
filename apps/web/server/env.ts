import { z } from "zod"

import { envSpec } from "./env-spec.mjs"

const values = z.object({
  DATABASE_URL: z
    .string()
    .refine(
      (value) => /^postgres(ql)?:\/\//.test(value),
      "must start with postgresql:// or postgres://"
    ),
  SESSION_SECRET: z.string().min(32, "must be at least 32 characters long"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  BETTER_AUTH_URL: z
    .string()
    .refine(
      (value) => /^https?:\/\//.test(value),
      "must start with http:// or https://"
    )
    .optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_FROM: z.string().optional(),
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  EMAIL_OUTBOX_DIR: z.string().optional(),
  DEEPSEEK_API_KEY: z.string().optional(),
  DEEPSEEK_BASE_URL: z
    .string()
    .refine(
      (value) => /^https?:\/\//.test(value),
      "must start with http:// or https://"
    )
    .default("https://api.deepseek.com"),
  DEEPSEEK_MODEL: z.string().default("deepseek-flash"),
  DAILY_JOB_SECRET: z.string().optional(),
  RECEIPTS_DIR: z.string().optional(),
  RECEIPTS_STORAGE: z.enum(["local", "database"]).optional(),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
})

export type Env = z.infer<typeof values>

export class EnvValidationError extends Error {
  constructor(public readonly problems: string[]) {
    super(
      [
        "Invalid environment configuration:",
        ...problems.map((problem) => `  - ${problem}`),
        "",
        "Fix the values in .env at the repository root. See .env.example for the full list.",
      ].join("\n")
    )
    this.name = "EnvValidationError"
  }
}

/**
 * Validates an environment object. Kept pure so tests and tools can pass
 * their own values without touching process.env.
 */
export function parseEnv(raw: Record<string, string | undefined>): Env {
  const problems: string[] = []
  const present: Record<string, unknown> = {}

  for (const item of envSpec) {
    const value = raw[item.name]
    if (value === undefined || value.trim() === "") {
      if (item.required) {
        problems.push(`${item.name} is missing`)
      }
      present[item.name] = undefined
    } else {
      present[item.name] = value.trim()
    }
  }

  if ("NODE_ENV" in raw) {
    present.NODE_ENV = raw.NODE_ENV
  }

  const result = values.safeParse(present)
  if (!result.success) {
    for (const issue of result.error.issues) {
      const name = issue.path.join(".") || "environment"
      // Missing required values already have a clearer message above.
      if (issue.code === "invalid_type" && issue.input === undefined) continue
      problems.push(`${name} ${issue.message}`)
    }
  }

  if (problems.length > 0 || !result.success) {
    throw new EnvValidationError(problems)
  }

  return result.data
}

let cached: Env | undefined

/** Returns the validated environment, throwing a readable error on the first call if it is invalid. */
export function getEnv(): Env {
  if (!cached) {
    cached = parseEnv(process.env)
  }
  return cached
}

/** Test helper: clears the cached environment so a new parse happens on the next call. */
export function resetEnvCache(): void {
  cached = undefined
}
