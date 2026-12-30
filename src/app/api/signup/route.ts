import { NextResponse } from "next/server"
import {
  clearLoginFailures,
  clientIp,
  createAccount,
  loginBlocked,
  recordLoginFailure,
  requestIsHttps,
  startSession,
} from "@/lib/auth"
import { COOKIE_NAME, SESSION_MAX_AGE, sessionSecret } from "@/lib/session-token"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

function redirectTo(path: string) {
  return new NextResponse(null, { status: 303, headers: { Location: path } })
}

function back(error: string) {
  return redirectTo(`/signup?error=${encodeURIComponent(error)}`)
}

export async function POST(request: Request) {
  const form = await request.formData()
  const ip = clientIp(request.headers)
  if (!sessionSecret()) return back("secret")
  if (await loginBlocked(ip)) return back("rate")
  const email = String(form.get("email") || "")
  const password = String(form.get("password") || "")
  const confirm = String(form.get("confirm") || "")
  const farm = String(form.get("farm_name") || "").trim()
  if (password !== confirm) return back("mismatch")
  const created = await createAccount(email, password, farm ? farm.slice(0, 80) : null)
  if ("error" in created) {
    await recordLoginFailure(ip)
    return back(created.error === "Use at least 8 characters." ? "short" : created.error === "Enter an email address." ? "email" : created.error?.includes("already") ? "taken" : "bad")
  }
  await clearLoginFailures(ip)
  const session = await startSession(created.user)
  const response = redirectTo("/")
  response.cookies.set(COOKIE_NAME, session.token, {
    httpOnly: true,
    sameSite: "lax",
    secure: requestIsHttps(request.headers),
    path: "/",
    maxAge: SESSION_MAX_AGE,
  })
  return response
}
