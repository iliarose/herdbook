import crypto from "crypto"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getDb } from "./db"
import { COOKIE_NAME, SESSION_MAX_AGE, sessionSecret, signToken, verifyToken } from "./session-token"

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 8

export function clientIp(headerList: Headers) {
  const forwarded = headerList.get("x-forwarded-for")
  const hop = forwarded ? forwarded.split(",")[0].trim() : headerList.get("x-real-ip")?.trim() || "unknown"
  return hop.slice(0, 80) || "unknown"
}

export function requestIsHttps(headerList: Headers) {
  return headerList.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https"
}

export async function passwordConfigured() {
  if (process.env.HERDBOOK_PASSWORD) return true
  const row = await (await getDb()).prepare("SELECT value FROM meta WHERE key = 'password_hash'").get() as { value: string } | undefined
  return Boolean(row?.value)
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16)
  const hash = crypto.scryptSync(password, salt, 32, { N: 16384, r: 8, p: 1 })
  return `scrypt$16384$8$1$${salt.toString("hex")}$${hash.toString("hex")}`
}

export function verifyScrypt(password: string, stored: string) {
  const parts = stored.split("$")
  if (parts.length !== 6 || parts[0] !== "scrypt") return false
  const N = Number(parts[1])
  const r = Number(parts[2])
  const p = Number(parts[3])
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false
  const salt = Buffer.from(parts[4], "hex")
  const expected = Buffer.from(parts[5], "hex")
  if (salt.length === 0 || expected.length === 0) return false
  const actual = crypto.scryptSync(password, salt, expected.length, { N, r, p })
  return crypto.timingSafeEqual(actual, expected)
}

function sameText(left: string, right: string) {
  const a = crypto.createHash("sha256").update(left).digest()
  const b = crypto.createHash("sha256").update(right).digest()
  return crypto.timingSafeEqual(a, b)
}

export async function passwordMatches(password: string) {
  const envPassword = process.env.HERDBOOK_PASSWORD
  if (envPassword) return sameText(password, envPassword)
  const row = await (await getDb()).prepare("SELECT value FROM meta WHERE key = 'password_hash'").get() as { value: string } | undefined
  if (!row?.value) return false
  return verifyScrypt(password, row.value)
}

export async function loginBlocked(ip: string) {
  const db = await getDb()
  const cutoff = new Date(Date.now() - WINDOW_MS).toISOString()
  await db.prepare("DELETE FROM login_attempts WHERE at < ?").run(cutoff)
  const row = await db.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?").get(ip) as { n: number }
  return Number(row.n) >= MAX_ATTEMPTS
}

export async function recordLoginFailure(ip: string) {
  await (await getDb()).prepare("INSERT INTO login_attempts (ip, at) VALUES (?, ?)").run(ip, new Date().toISOString())
}

export async function clearLoginFailures(ip: string) {
  await (await getDb()).prepare("DELETE FROM login_attempts WHERE ip = ?").run(ip)
}

export async function savePasswordHash(password: string) {
  await (await getDb())
    .prepare("INSERT INTO meta (key, value) VALUES ('password_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(hashPassword(password))
}

export async function startSession() {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE
  const id = crypto.randomBytes(32).toString("hex")
  const now = new Date().toISOString()
  await (await getDb()).prepare("DELETE FROM sessions WHERE expires_at < ?").run(now)
  await (await getDb()).prepare("INSERT INTO sessions (id, expires_at, created_at) VALUES (?, ?, ?)").run(id, new Date(exp * 1000).toISOString(), now)
  const secret = sessionSecret()
  const token = await signToken(id, exp, secret)
  return { token, maxAge: SESSION_MAX_AGE }
}

export async function endSession(id: string) {
  await (await getDb()).prepare("DELETE FROM sessions WHERE id = ?").run(id)
}

export async function currentSession() {
  const jar = await cookies()
  const secret = sessionSecret()
  const parsed = await verifyToken(jar.get(COOKIE_NAME)?.value, secret)
  if (!parsed) return null
  const row = await (await getDb()).prepare("SELECT id, expires_at FROM sessions WHERE id = ?").get(parsed.sid) as
    | { id: string; expires_at: string }
    | undefined
  if (!row || row.expires_at <= new Date().toISOString()) return null
  return { id: row.id }
}

export async function requireUser() {
  const session = await currentSession()
  if (!session) redirect("/login")
  return session
}

export function safeNext(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/login")) return "/"
  return value
}
