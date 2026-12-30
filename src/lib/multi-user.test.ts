import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herd-users-"))
process.env.DATABASE_PATH = path.join(dir, "herd.sqlite")
process.env.HERDBOOK_SQLITE = "node"
process.env.SESSION_SECRET = "test-secret"
process.env.HERDBOOK_PASSWORD = "barn-key"

test("owner keeps 18 cattle and a new account sees none of them", async () => {
  const { createAccount } = await import("./auth")
  const { getAnimal, getDb, listAnimals } = await import("./db")
  const db = await getDb()
  const ownerRows = await db.prepare("SELECT COUNT(*) AS n FROM animals WHERE user_id = 1").get() as { n: number }
  assert.equal(ownerRows.n, 18)
  const owner = await db.prepare("SELECT email, farm_name, role, password_hash FROM users WHERE id = 1").get() as {
    email: string
    farm_name: string
    role: string
    password_hash: string | null
  }
  assert.equal(owner.email, "roxnwine@gmail.com")
  assert.equal(owner.farm_name, "Mini Mint Farm")
  assert.equal(owner.role, "owner")
  assert.equal(owner.password_hash, null)

  const created = await createAccount("neighbor@example.com", "pasture-gate", "Hill Place")
  assert.equal("user" in created, true)
  if (!("user" in created) || !created.user) return
  const neighbor = created.user
  assert.equal((await listAnimals(neighbor.id)).length, 0)
  assert.equal(await getAnimal(1, neighbor.id), undefined)
  const settings = await db.prepare("SELECT COUNT(*) AS n FROM species_settings WHERE user_id = ?").get(neighbor.id) as { n: number }
  assert.equal(settings.n, 5)

  assert.equal((await listAnimals(1)).length, 18)
  assert.equal((await getAnimal(1, 1))?.user_id, 1)
})
