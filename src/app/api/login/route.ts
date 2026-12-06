import { NextResponse } from "next/server"
import {
  clearLoginFailures,
  clientIp,
  loginBlocked,
  passwordConfigured,
  passwordMatches,
  recordLoginFailure,
  requestIsHttps,
  safeNext,
  savePasswordHash,
  startSession,
} from "@/lib/auth"
import { COOKIE_NAME, SESSION_MAX_AGE, sessionSecret } from "@/lib/session-token"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function redirectTo(path: string) {
  return new NextResponse(null, { status: 303, headers: { Location: path } })
}

function back(error: string, next: string) {
  const params = new URLSearchParams({ error })
  if (next !== "/") params.set("next", next)
  return redirectTo(`/login?${params.toString()}`)
}

function signedIn(token: string, next: string, headerList: Headers) {
  const response = redirectTo(next)
  response.cookies.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: requestIsHttps(headerList),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  })
  return response
}

export async function POST(request: Request) {
  const form = await request.formData()
  const next = safeNext(String(form.get("next") || "/"))
  const ip = clientIp(request.headers)
  if (!sessionSecret()) return back("secret", next)
  if (await loginBlocked(ip)) return back("rate", next)
  const mode = String(form.get("mode") || "login")
  if (mode === "setup") {
    if (await passwordConfigured()) return back("configured", next)
    const password = String(form.get("password") || "")
    const confirm = String(form.get("confirm") || "")
    if (password.length < 8) return back("short", next)
    if (password !== confirm) return back("mismatch", next)
    await savePasswordHash(password)
    await clearLoginFailures(ip)
    const session = await startSession()
    return signedIn(session.token, "/", request.headers)
  }
  const password = String(form.get("password") || "")
  if (!await passwordMatches(password)) {
    await recordLoginFailure(ip)
    return back("bad", next)
  }
  await clearLoginFailures(ip)
  const session = await startSession()
  return signedIn(session.token, next, request.headers)
}
