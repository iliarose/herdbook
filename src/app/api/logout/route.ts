import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { endSession, requestIsHttps } from "@/lib/auth"
import { COOKIE_NAME, sessionSecret, verifyToken } from "@/lib/session-token"

export const dynamic = "force-dynamic"
export const runtime = "nodejs"

export async function POST(request: Request) {
  const jar = await cookies()
  const parsed = await verifyToken(jar.get(COOKIE_NAME)?.value, sessionSecret())
  if (parsed) await endSession(parsed.sid)
  const response = new NextResponse(null, { status: 303, headers: { Location: "/login" } })
  response.cookies.set(COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: requestIsHttps(request.headers),
    path: "/",
    maxAge: 0,
  })
  return response
}
