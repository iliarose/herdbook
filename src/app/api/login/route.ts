import { NextResponse } from "next/server"
import {
  clearLoginFailures,
  clientIp,
  findUserByEmail,
  loginBlocked,
  passwordMatches,
  recordLoginFailure,
  requestIsHttps,
  safeNext,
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

export async function POST(request: Request) {
  const form = await request.formData()
  const next = safeNext(String(form.get("next") || "/"))
  const ip = clientIp(request.headers)
  if (!sessionSecret()) return back("secret", next)
  if (await loginBlocked(ip)) return back("rate", next)
  const email = String(form.get("email") || "")
  const password = String(form.get("password") || "")
  const user = email ? await findUserByEmail(email) : undefined
  if (!user || !await passwordMatches(user, password)) {
    await recordLoginFailure(ip)
    return back("bad", next)
  }
  await clearLoginFailures(ip)
  const session = await startSession(user)
  const response = redirectTo(next)
  response.cookies.set(COOKIE_NAME, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: requestIsHttps(request.headers),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  })
  return response
}
