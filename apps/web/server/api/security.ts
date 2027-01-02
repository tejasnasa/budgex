import { ForbiddenError } from "@/server/errors"
import { getEnv } from "@/server/env"

import { rateLimit } from "./rate-limit"

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"])

function allowedOrigins(request: Request): Set<string> {
  const allowed = new Set<string>()
  try {
    allowed.add(new URL(request.url).origin)
  } catch {
    // Ignore malformed request URLs; they will fail elsewhere.
  }
  const configured = getEnv().BETTER_AUTH_URL
  if (configured) {
    try {
      allowed.add(new URL(configured).origin)
    } catch {
      // Invalid configuration is caught by env validation.
    }
  }
  return allowed
}

/**
 * Blocks cross-site browser requests to cookie-authenticated mutation endpoints.
 * Non-browser clients without Origin headers remain compatible.
 */
export function assertSameOrigin(request: Request): void {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) return

  const fetchSite = request.headers.get("sec-fetch-site")
  if (fetchSite === "cross-site") {
    throw new ForbiddenError("Cross-site request blocked.")
  }
  const origin = request.headers.get("origin")
  if (!origin) return
  if (!allowedOrigins(request).has(origin)) {
    throw new ForbiddenError("Cross-site request blocked.")
  }
}

export function enforceUserRateLimit(
  userId: string,
  bucket: string,
  options: { limit: number; windowMs: number }
): void {
  rateLimit(`${bucket}:${userId}`, options)
}
