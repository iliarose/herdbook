import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herd-auth-"))
process.env.DATABASE_PATH = path.join(dir, "herd.sqlite")
process.env.HERDBOOK_SQLITE = "node"
process.env.SESSION_SECRET = "test-secret"
delete process.env.HERDBOOK_PASSWORD

test("scrypt hash, env password, and login rate limit", async () => {
  const auth = await import("./auth")
  const stored = auth.hashPassword("pasture-gate")
  assert.equal(auth.verifyScrypt("pasture-gate", stored), true)
  assert.equal(auth.verifyScrypt("wrong-gate", stored), false)
  assert.equal(auth.safeNext("//evil.example"), "/")
  assert.equal(auth.safeNext("/animals/3"), "/animals/3")
  assert.equal(auth.safeNext("/login"), "/")

  process.env.HERDBOOK_PASSWORD = "barn-key"
  assert.equal(await auth.passwordConfigured(), true)
  assert.equal(await auth.passwordMatches("barn-key"), true)
  assert.equal(await auth.passwordMatches("other"), false)
  delete process.env.HERDBOOK_PASSWORD

  assert.equal(await auth.loginBlocked("198.51.100.4"), false)
  for (let i = 0; i < 8; i += 1) await auth.recordLoginFailure("198.51.100.4")
  assert.equal(await auth.loginBlocked("198.51.100.4"), true)
  assert.equal(await auth.loginBlocked("198.51.100.5"), false)
  await auth.clearLoginFailures("198.51.100.4")
  assert.equal(await auth.loginBlocked("198.51.100.4"), false)
})

test("session token signature expires and rejects tampering", async () => {
  const tokenLib = await import("./session-token")
  const exp = Math.floor(Date.now() / 1000) + 60
  const sid = "ab".repeat(32)
  const token = await tokenLib.signToken(sid, exp, "test-secret")
  const parsed = await tokenLib.verifyToken(token, "test-secret")
  assert.equal(parsed?.sid, sid)
  assert.equal(await tokenLib.verifyToken(token, "other-secret"), null)
  const [id, stamp, signature] = token.split(".")
  assert.equal(await tokenLib.verifyToken(`${id}.${stamp}.${signature.slice(0, -1)}0`, "test-secret"), null)
  const expired = await tokenLib.signToken(sid, Math.floor(Date.now() / 1000) - 10, "test-secret")
  assert.equal(await tokenLib.verifyToken(expired, "test-secret"), null)
  assert.equal(tokenLib.sessionSecret(), "test-secret")
})
