export const COOKIE_NAME = "herdbook_session"
export const SESSION_MAX_AGE = 60 * 60 * 24 * 14

export function sessionSecret() {
  const secret = process.env.SESSION_SECRET
  if (secret) return secret
  if (process.env.NODE_ENV === "production") return ""
  return "herdbook-dev-only-secret"
}

function hex(bytes: ArrayBuffer) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("")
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

export async function signToken(sid: string, exp: number, secret: string) {
  const payload = `${sid}.${exp}`
  const signature = await hmac(secret, payload)
  return `${payload}.${signature}`
}

export async function verifyToken(token: string | undefined, secret: string): Promise<{ sid: string; exp: number } | null> {
  if (!token || !secret) return null
  const parts = token.split(".")
  if (parts.length !== 3) return null
  const [sid, expRaw, signature] = parts
  if (!/^[a-f0-9]{64}$/.test(sid) || !/^\d+$/.test(expRaw) || !/^[a-f0-9]+$/.test(signature)) return null
  const exp = Number(expRaw)
  if (!Number.isFinite(exp) || exp * 1000 <= Date.now()) return null
  const expected = await hmac(secret, `${sid}.${expRaw}`)
  if (!sameHex(expected, signature)) return null
  return { sid, exp }
}
