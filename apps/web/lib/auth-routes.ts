export const AUTH_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify",
] as const

/** Every route behind the signed-in shell. The proxy only does a fast cookie check; layouts and services check again. */
export const PROTECTED_PATHS = [
  "/dashboard",
  "/transactions",
  "/accounts",
  "/budgets",
  "/goals",
  "/bills",
  "/debts",
  "/reports",
  "/ask",
  "/import",
  "/shared",
  "/settings",
  "/kitchen-sink",
] as const

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )
}

export function isAuthPath(pathname: string): boolean {
  return AUTH_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  )
}

/** Accepts only same-origin absolute paths so a `next` parameter cannot become an open redirect. */
export function safeNextPath(value: string | null | undefined): string {
  if (!value) return "/dashboard"
  if (!value.startsWith("/") || value.startsWith("//")) return "/dashboard"
  if (value.startsWith("/api") || isAuthPath(value.split("?")[0] ?? "")) {
    return "/dashboard"
  }
  return value
}
