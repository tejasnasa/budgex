import { describe, expect, it } from "vitest"

import { authErrorMessage } from "@/features/auth/client-errors"
import {
  AUTH_PATHS,
  isAuthPath,
  isProtectedPath,
  PROTECTED_PATHS,
  safeNextPath,
} from "@/lib/auth-routes"
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
  errorBody,
  toErrorResponse,
} from "@/server/errors"

describe("route lists", () => {
  it("matches protected routes exactly and below them", () => {
    for (const path of PROTECTED_PATHS) {
      expect(isProtectedPath(path)).toBe(true)
      expect(isProtectedPath(`${path}/nested`)).toBe(true)
    }
    expect(isProtectedPath("/")).toBe(false)
    expect(isProtectedPath("/dashboard-extra")).toBe(false)
    expect(isProtectedPath("/login")).toBe(false)
  })

  it("matches auth routes and allows nested paths", () => {
    for (const path of AUTH_PATHS) {
      expect(isAuthPath(path)).toBe(true)
      expect(isAuthPath(`${path}/extra`)).toBe(true)
    }
    expect(isAuthPath("/settings")).toBe(false)
  })
})

describe("safeNextPath", () => {
  it("defaults to the dashboard for empty input", () => {
    expect(safeNextPath(undefined)).toBe("/dashboard")
    expect(safeNextPath(null)).toBe("/dashboard")
    expect(safeNextPath("")).toBe("/dashboard")
  })

  it("accepts same-origin paths with query strings", () => {
    expect(safeNextPath("/transactions?page=2")).toBe("/transactions?page=2")
    expect(safeNextPath("/settings")).toBe("/settings")
  })

  it("rejects external, protocol-relative, API and auth destinations", () => {
    expect(safeNextPath("https://example.com/dashboard")).toBe("/dashboard")
    expect(safeNextPath("//example.com/dashboard")).toBe("/dashboard")
    expect(safeNextPath("/api/v1/accounts")).toBe("/dashboard")
    expect(safeNextPath("/login")).toBe("/dashboard")
    expect(safeNextPath("/signup?next=/dashboard")).toBe("/dashboard")
    expect(safeNextPath("dashboard")).toBe("/dashboard")
  })
})

describe("auth error messages", () => {
  it("maps known codes, 429s and falls back safely", () => {
    expect(
      authErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" }, "fallback")
    ).toBe("Email or password is incorrect.")
    expect(
      authErrorMessage({ code: "EMAIL_NOT_VERIFIED" }, "fallback")
    ).toContain("Verify your email")
    expect(authErrorMessage({ status: 429 }, "fallback")).toContain(
      "Too many attempts"
    )
    expect(
      authErrorMessage(
        { code: "SOMETHING_ELSE", message: "Raw error" },
        "fallback"
      )
    ).toBe("fallback")
    expect(authErrorMessage(null, "fallback")).toBe("fallback")
  })
})

describe("error responses", () => {
  it("builds the shared error body with optional fields", () => {
    const validation = new ValidationError({ name: "Required" })
    expect(validation).toMatchObject({
      name: "ValidationError",
      code: "VALIDATION_ERROR",
      status: 400,
      fields: { name: "Required" },
    })
    expect(errorBody(validation)).toEqual({
      error: {
        code: "VALIDATION_ERROR",
        message: "Please check the highlighted fields.",
        fields: { name: "Required" },
      },
    })

    const conflict = new ConflictError("Already exists", {
      name: "Choose another",
    })
    expect(errorBody(conflict).error.fields).toEqual({
      name: "Choose another",
    })
    expect(errorBody(new NotFoundError()).error.fields).toBeUndefined()
  })

  it("maps typed errors to status codes and hides unknown internals", () => {
    expect(toErrorResponse(new UnauthorizedError())).toMatchObject({
      status: 401,
      body: {
        error: { code: "UNAUTHORIZED", message: "Sign in to continue." },
      },
    })
    expect(toErrorResponse(new ForbiddenError())).toMatchObject({
      status: 403,
      body: { error: { code: "FORBIDDEN" } },
    })
    expect(toErrorResponse(new NotFoundError("Missing record"))).toMatchObject({
      status: 404,
      body: { error: { code: "NOT_FOUND", message: "Missing record" } },
    })
    expect(
      toErrorResponse(new AppError("RATE_LIMITED", 429, "Slow down"))
    ).toMatchObject({
      status: 429,
      body: { error: { code: "RATE_LIMITED" } },
    })
    expect(toErrorResponse(new Error("database password leaked"))).toEqual({
      status: 500,
      body: {
        error: {
          code: "INTERNAL_ERROR",
          message: "Something went wrong. Please try again.",
        },
      },
    })
  })
})
