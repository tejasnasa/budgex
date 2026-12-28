import { describe, expect, it } from "vitest"

import { createLogger, redact, type LogEntry } from "./logger"

describe("redact", () => {
  it("removes passwords and tokens from nested objects", () => {
    const input = {
      user: {
        id: "user_1",
        password: "hunter2",
        session: {
          accessToken: "tok_123",
          refresh_token: "tok_456",
          safe: "kept",
        },
      },
      request: {
        headers: {
          authorization: "Bearer abc",
          cookie: "session=xyz",
        },
      },
    }

    expect(redact(input)).toEqual({
      user: {
        id: "user_1",
        password: "[REDACTED]",
        session: {
          accessToken: "[REDACTED]",
          refresh_token: "[REDACTED]",
          safe: "kept",
        },
      },
      request: {
        headers: {
          authorization: "[REDACTED]",
          cookie: "[REDACTED]",
        },
      },
    })
  })

  it("removes notes, amounts and emails", () => {
    const input = {
      transaction: {
        amount: 45000,
        amountMinor: 45000,
        note: "lunch with Sam",
        payee: { email: "sam@example.com" },
      },
    }

    expect(redact(input)).toEqual({
      transaction: {
        amount: "[REDACTED]",
        amountMinor: "[REDACTED]",
        note: "[REDACTED]",
        payee: { email: "[REDACTED]" },
      },
    })
  })

  it("redacts inside arrays and preserves non-sensitive fields", () => {
    const input = {
      entries: [
        { id: 1, secret: "a" },
        { id: 2, nested: [{ apiKey: "k" }] },
      ],
    }

    expect(redact(input)).toEqual({
      entries: [
        { id: 1, secret: "[REDACTED]" },
        { id: 2, nested: [{ apiKey: "[REDACTED]" }] },
      ],
    })
  })

  it("handles errors, bigints, dates and cycles", () => {
    const error = new Error("boom", { cause: { token: "hidden" } })
    const cyclic: Record<string, unknown> = { name: "loop" }
    cyclic.self = cyclic

    const result = redact({
      err: error,
      id: BigInt(123),
      at: new Date("2026-01-02T03:04:05.000Z"),
      cyclic,
    }) as Record<string, unknown>

    expect(result.err).toMatchObject({ name: "Error", message: "boom" })
    expect((result.err as { cause: unknown }).cause).toEqual({
      token: "[REDACTED]",
    })
    expect(result.id).toBe("123")
    expect(result.at).toBe("2026-01-02T03:04:05.000Z")
    expect((result.cyclic as Record<string, unknown>).self).toBe("[Circular]")
  })
})

describe("createLogger", () => {
  function capture() {
    const entries: LogEntry[] = []
    const logger = createLogger({
      level: "debug",
      sink: (entry) => entries.push(entry),
      now: () => new Date("2026-01-02T03:04:05.000Z"),
    })
    return { entries, logger }
  }

  it("writes structured entries with level, time, message and redacted context", () => {
    const { entries, logger } = capture()

    logger.info("login attempt", {
      email: "tejas@example.com",
      nested: { password: "plaintext", token: "abc" },
      amount: 100,
    })

    expect(entries).toHaveLength(1)
    expect(entries[0]).toEqual({
      level: "info",
      time: "2026-01-02T03:04:05.000Z",
      msg: "login attempt",
      email: "[REDACTED]",
      nested: { password: "[REDACTED]", token: "[REDACTED]" },
      amount: "[REDACTED]",
    })
    expect(JSON.stringify(entries[0])).not.toContain("plaintext")
    expect(JSON.stringify(entries[0])).not.toContain("tejas@example.com")
  })

  it("respects the minimum level", () => {
    const entries: LogEntry[] = []
    const logger = createLogger({
      level: "warn",
      sink: (entry) => entries.push(entry),
    })

    logger.debug("hidden")
    logger.info("hidden")
    logger.warn("shown")
    logger.error("shown too")

    expect(entries.map((entry) => entry.msg)).toEqual(["shown", "shown too"])
  })
})
