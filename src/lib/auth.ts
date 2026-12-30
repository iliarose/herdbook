import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { ensureUserDefaults, getDb } from "./db"
import { COOKIE_NAME, SESSION_MAX_AGE, sessionSecret, signToken, verifyToken, type SessionClaims } from "./session-token"
import { peekViewer, setViewer, type Viewer } from "./user-context"

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 8
const PBKDF2_ITERATIONS = 100_000

export type Account = {
  id: number
  email: string
  farm_name: string | null
  password_hash: string | null
  role: "owner" | "user"
}

export function clientIp(headerList: Headers) {
  const forwarded = headerList.get("x-forwarded-for")
  const hop = forwarded ? forwarded.split(",")[0].trim() : headerList.get("x-real-ip")?.trim() || "unknown"
  return hop.slice(0, 80) || "unknown"
}

export function requestIsHttps(headerList: Headers) {
  return headerList.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https"
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

function hex(bytes: ArrayBuffer | Uint8Array) {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  return [...view].map((byte) => byte.toString(16).padStart(2, "0")).join("")
}

function fromHex(text: string) {
  if (!/^[a-f0-9]+$/.test(text) || text.length % 2) return null
  const bytes = new Uint8Array(text.length / 2)
  for (let i = 0; i < bytes.length; i += 1) bytes[i] = Number.parseInt(text.slice(i * 2, i * 2 + 2), 16)
  return bytes
}

function sameBytes(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false
  let diff = 0
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i]
  return diff === 0
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"])
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256)
  return new Uint8Array(bits)
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2$${PBKDF2_ITERATIONS}$${hex(salt)}$${hex(hash)}`
}

export async function verifyPasswordHash(password: string, stored: string) {
  const parts = stored.split("$")
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false
  const iterations = Number(parts[1])
  const salt = fromHex(parts[2])
  const expected = fromHex(parts[3])
  if (!Number.isInteger(iterations) || iterations < 1 || !salt || !expected) return false
  const actual = await pbkdf2(password, salt, iterations)
  return sameBytes(actual, expected)
}

async function sameText(left: string, right: string) {
  const a = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(left)))
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(right)))
  return sameBytes(a, b)
}

export async function findUserByEmail(email: string): Promise<Account | undefined> {
  const row = await (await getDb()).prepare("SELECT id, email, farm_name, password_hash, role FROM users WHERE email = ?").get(normalizeEmail(email)) as Account | undefined
  return row
}

export async function passwordMatches(user: Account, password: string) {
  if (user.password_hash) return verifyPasswordHash(password, user.password_hash)
  if (user.role !== "owner") return false
  const envPassword = process.env.HERDBOOK_PASSWORD
  if (envPassword) return sameText(password, envPassword)
  return false
}

export async function createAccount(email: string, password: string, farmName: string | null) {
  const normalized = normalizeEmail(email)
  if (!normalized.includes("@") || normalized.length > 200) return { error: "Enter an email address." }
  if (password.length < 8) return { error: "Use at least 8 characters." }
  if (await findUserByEmail(normalized)) return { error: "That email already has an account. Sign in instead." }
  const hash = await hashPassword(password)
  const db = await getDb()
  const result = await db.prepare(`
    INSERT INTO users (email, farm_name, password_hash, role, created_at)
    VALUES (?, ?, ?, 'user', ?)
  `).run(normalized, farmName, hash, new Date().toISOString())
  const id = Number(result.lastInsertRowid)
  await ensureUserDefaults(db, id)
  const user = await findUserByEmail(normalized)
  if (!user) return { error: "The account could not be created." }
  return { user }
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

export async function startSession(user: Account) {
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE
  const sid = [...crypto.getRandomValues(new Uint8Array(32))].map((byte) => byte.toString(16).padStart(2, "0")).join("")
  const now = new Date().toISOString()
  const db = await getDb()
  await db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now)
  await db.prepare("INSERT INTO sessions (id, expires_at, created_at, user_id) VALUES (?, ?, ?, ?)").run(sid, new Date(exp * 1000).toISOString(), now, user.id)
  const claims: SessionClaims = { sid, userId: user.id, email: user.email, role: user.role, exp }
  const token = await signToken(claims, sessionSecret())
  return { token, maxAge: SESSION_MAX_AGE }
}

export async function endSession(id: string) {
  await (await getDb()).prepare("DELETE FROM sessions WHERE id = ?").run(id)
}

export async function currentSession(): Promise<Viewer | null> {
  const cached = peekViewer()
  if (cached) return cached
  const jar = await cookies()
  const parsed = await verifyToken(jar.get(COOKIE_NAME)?.value, sessionSecret())
  if (!parsed) return null
  const row = await (await getDb()).prepare("SELECT id, expires_at, user_id FROM sessions WHERE id = ?").get(parsed.sid) as
    | { id: string; expires_at: string; user_id: number | null }
    | undefined
  if (!row || row.expires_at <= new Date().toISOString()) return null
  if (row.user_id && row.user_id !== parsed.userId) return null
  const user = await (await getDb()).prepare("SELECT id, email, farm_name, role FROM users WHERE id = ?").get(parsed.userId) as
    | { id: number; email: string; farm_name: string | null; role: "owner" | "user" }
    | undefined
  if (!user) return null
  const viewer: Viewer = { userId: user.id, email: user.email, role: user.role, sid: row.id, farmName: user.farm_name }
  setViewer(viewer)
  return viewer
}

export async function requireUser() {
  const session = await currentSession()
  if (!session) redirect("/login")
  return session
}

export async function requireOwner() {
  const session = await requireUser()
  if (session.role !== "owner") redirect("/")
  return session
}

export function safeNext(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/login") || value.startsWith("/signup")) return "/"
  return value
}
