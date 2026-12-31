import { NextResponse, type NextRequest } from "next/server"

import { isProtectedPath } from "@/lib/auth-routes"

function hasSessionCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some((cookie) => cookie.name.includes("better-auth.session_token"))
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (isProtectedPath(pathname) && !hasSessionCookie(request)) {
    const destination = request.nextUrl.clone()
    destination.pathname = "/login"
    destination.search = `?next=${encodeURIComponent(`${pathname}${search}`)}`
    return NextResponse.redirect(destination)
  }
  return NextResponse.next()
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml).*)",
  ],
}
