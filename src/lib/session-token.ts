export const COOKIE_NAME = "herdbook_session"
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14

export type SessionClaims = {
  sid: string
  userId: number
  email: string
  role: "owner" | "user"
  exp: number
}

export function sessionSecret() {
  const secret = process.env.SESSION_SECRET
  if (secret) return secret
  if (process.env.NODE_ENV === "production") return ""
  return "herdbook-dev-only-secret"
}

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

function toBase64Url(text: string) {
  const bytes = new TextEncoder().encode(text)
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
}

function fromBase64Url(text: string) {
  const padded = text.replaceAll("-", "+").replaceAll("_", "/") + "===".slice((text.length + 3) % 4)
  const binary = atob(padded)
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

async function hmac(secret: string, payload: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"])
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload))
  return hex(signature)
}

function sameHex(left: string, right: string) {
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i += 1) diff |= left.charCodeAt(i) ^ right.charCodeAt(i)
  return diff === 0
}

export async function signToken(claims: SessionClaims, secret: string) {
  const payload = toBase64Url(JSON.stringify(claims))
  const signature = await hmac(secret, payload)
  return `${payload}.${signature}`
}

export async function verifyToken(token: string | undefined, secret: string): Promise<SessionClaims | null> {
  if (!token || !secret) return null
  const parts = token.split(".")
  if (parts.length !== 2) return null
  const [payload, signature] = parts
  if (!payload || !/^[a-f0-9]+$/.test(signature)) return null
  const expected = await hmac(secret, payload)
  if (!sameHex(expected, signature)) return null
  try {
    const claims = JSON.parse(fromBase64Url(payload)) as SessionClaims
    if (!claims || typeof claims.sid !== "string" || !/^[a-f0-9]{64}$/.test(claims.sid)) return null
    if (!Number.isInteger(claims.userId) || claims.userId < 1) return null
    if (typeof claims.email !== "string" || !claims.email) return null
    if (claims.role !== "owner" && claims.role !== "user") return null
    if (!Number.isFinite(claims.exp) || claims.exp * 1000 <= Date.now()) return null
    return claims
  } catch {
    return null
  }
}
