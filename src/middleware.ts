import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { COOKIE_NAME, sessionSecret, verifyToken } from "./lib/session-token"

const OPEN = new Set(["/login", "/signup", "/api/login", "/api/signup", "/api/logout"])

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const headers = new Headers(request.headers)
  headers.set("x-herdbook-pathname", pathname)
  if (OPEN.has(pathname)) return NextResponse.next({ request: { headers } })
  const session = await verifyToken(request.cookies.get(COOKIE_NAME)?.value, sessionSecret())
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sign in required." }, { status: 401 })
    }
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    url.search = ""
    if (pathname !== "/") url.searchParams.set("next", pathname)
    return NextResponse.redirect(url)
  }
  return NextResponse.next({ request: { headers } })
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg).*)"],
}
