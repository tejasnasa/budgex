import { readFileSync } from "node:fs"
import { fileURLToPath } from "node:url"

import { describe, expect, it } from "vitest"

import { renderEnvExample } from "./env-example.mjs"
import { envSpec } from "./env-spec.mjs"
import { EnvValidationError, parseEnv } from "./env"

const VALID = {
  DATABASE_URL: "postgresql://budgex:budgex@localhost:5432/budgex",
  SESSION_SECRET: "a".repeat(40),
}

function problemsFrom(fn: () => unknown): string[] {
  try {
    fn()
  } catch (error) {
    if (error instanceof EnvValidationError) return error.problems
    throw error
  }
  throw new Error("Expected validation to fail")
}

describe("parseEnv", () => {
  it("accepts valid values and applies defaults", () => {
    const env = parseEnv(VALID)
    expect(env.DATABASE_URL).toBe(VALID.DATABASE_URL)
    expect(env.SESSION_SECRET).toBe(VALID.SESSION_SECRET)
    expect(env.LOG_LEVEL).toBe("info")
    expect(env.NODE_ENV).toBe("development")
  })

  it("trims values from the environment file", () => {
    const env = parseEnv({
      DATABASE_URL: `  ${VALID.DATABASE_URL}  `,
      SESSION_SECRET: ` ${VALID.SESSION_SECRET} `,
      LOG_LEVEL: " debug ",
    })
    expect(env.DATABASE_URL).toBe(VALID.DATABASE_URL)
    expect(env.LOG_LEVEL).toBe("debug")
  })

  it("lists every missing required variable in a readable error", () => {
    const problems = problemsFrom(() => parseEnv({}))
    expect(problems).toEqual(
      expect.arrayContaining([
        "DATABASE_URL is missing",
        "SESSION_SECRET is missing",
      ])
    )
  })

  it("explains how to fix the environment in the error message", () => {
    try {
      parseEnv({})
      throw new Error("Expected validation to fail")
    } catch (error) {
      expect(error).toBeInstanceOf(EnvValidationError)
      const message = (error as Error).message
      expect(message).toContain("Invalid environment configuration")
      expect(message).toContain("DATABASE_URL is missing")
      expect(message).toContain(".env.example")
    }
  })

  it("rejects a short session secret", () => {
    const problems = problemsFrom(() =>
      parseEnv({ ...VALID, SESSION_SECRET: "too-short" })
    )
    expect(
      problems.some((problem) => problem.startsWith("SESSION_SECRET"))
    ).toBe(true)
  })

  it("rejects a database URL that is not PostgreSQL", () => {
    const problems = problemsFrom(() =>
      parseEnv({ ...VALID, DATABASE_URL: "mysql://localhost/budgex" })
    )
    expect(problems.some((problem) => problem.startsWith("DATABASE_URL"))).toBe(
      true
    )
  })

  it("rejects an unknown log level", () => {
    const problems = problemsFrom(() =>
      parseEnv({ ...VALID, LOG_LEVEL: "loud" })
    )
    expect(problems.some((problem) => problem.startsWith("LOG_LEVEL"))).toBe(
      true
    )
  })

  it("treats blank required values as missing", () => {
    const problems = problemsFrom(() =>
      parseEnv({ ...VALID, DATABASE_URL: "   " })
    )
    expect(problems).toContain("DATABASE_URL is missing")
  })
})

describe(".env.example", () => {
  it("matches the environment variable list", () => {
    const file = readFileSync(
      fileURLToPath(new URL("../../../.env.example", import.meta.url)),
      "utf8"
    )
    expect(file.replace(/\r\n/g, "\n")).toBe(renderEnvExample(envSpec))
  })
})
