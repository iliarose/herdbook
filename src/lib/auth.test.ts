import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herd-auth-"))
process.env.DATABASE_PATH = path.join(dir, "herd.sqlite")
process.env.HERDBOOK_SQLITE = "node"
process.env.SESSION_SECRET = "test-secret"
process.env.HERDBOOK_PASSWORD = "barn-key"

test("owner password, pbkdf2, and login rate limit", async () => {
  const auth = await import("./auth")
  const stored = await auth.hashPassword("pasture-gate")
  assert.equal(stored.startsWith("pbkdf2$100000$"), true)
  assert.equal(await auth.verifyPasswordHash("pasture-gate", stored), true)
  assert.equal(await auth.verifyPasswordHash("wrong-gate", stored), false)
  assert.equal(auth.safeNext("//evil.example"), "/")
  assert.equal(auth.safeNext("/animals/3"), "/animals/3")
  assert.equal(auth.safeNext("/login"), "/")

  const owner = await auth.findUserByEmail("Roxnwine@gmail.com")
  assert.equal(owner?.id, 1)
  assert.equal(owner?.role, "owner")
  assert.equal(owner?.password_hash, null)
  assert.equal(await auth.passwordMatches(owner!, "barn-key"), true)
  assert.equal(await auth.passwordMatches(owner!, "other"), false)

  assert.equal(await auth.loginBlocked("198.51.100.4"), false)
  for (let i = 0; i < 8; i += 1) await auth.recordLoginFailure("198.51.100.4")
  assert.equal(await auth.loginBlocked("198.51.100.4"), true)
  assert.equal(await auth.loginBlocked("198.51.100.5"), false)
  await auth.clearLoginFailures("198.51.100.4")
  assert.equal(await auth.loginBlocked("198.51.100.4"), false)
})

test("session token carries the user and rejects tampering", async () => {
  const tokenLib = await import("./session-token")
  const exp = Math.floor(Date.now() / 1000) + 60
  const claims = { sid: "ab".repeat(32), userId: 1, email: "roxnwine@gmail.com", role: "owner" as const, exp }
  const token = await tokenLib.signToken(claims, "test-secret")
  const parsed = await tokenLib.verifyToken(token, "test-secret")
  assert.equal(parsed?.userId, 1)
  assert.equal(parsed?.email, "roxnwine@gmail.com")
  assert.equal(parsed?.role, "owner")
  assert.equal(await tokenLib.verifyToken(token, "other-secret"), null)
  const [payload, signature] = token.split(".")
  assert.equal(await tokenLib.verifyToken(`${payload}.${signature.slice(0, -1)}0`, "test-secret"), null)
  const expired = await tokenLib.signToken({ ...claims, exp: Math.floor(Date.now() / 1000) - 10 }, "test-secret")
  assert.equal(await tokenLib.verifyToken(expired, "test-secret"), null)
  assert.equal(tokenLib.sessionSecret(), "test-secret")
})
