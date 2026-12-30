import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test from "node:test"
import { createRequire } from "module"

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herd-sqljs-"))
process.env.HERDBOOK_SQLITE = "sqljs"
process.env.DATABASE_PATH = path.join(dir, "seed.sqlite")

test("sql.js persists a real database file and rolls back", async () => {
  const { ensureDatabaseReady, openDatabaseSync } = await import("./sqlite")
  await ensureDatabaseReady()
  const file = path.join(dir, "book.sqlite")
  const db = openDatabaseSync(file)
  db.exec("CREATE TABLE animals (id INTEGER PRIMARY KEY, name TEXT)")
  db.pragma("foreign_keys = ON")
  const inserted = db.prepare("INSERT INTO animals (name) VALUES (@name)").run({ name: "Sugar" })
  assert.equal(inserted.lastInsertRowid, 1)
  assert.equal(inserted.changes, 1)
  db.prepare("INSERT INTO animals (name) VALUES (?)").run("Rainy")
  const columns = db.prepare("PRAGMA table_info(animals)").all() as { name: string }[]
  assert.ok(columns.some((column) => column.name === "name"))
  const tx = db.transaction(() => {
    db.prepare("INSERT INTO animals (name) VALUES (?)").run("Nope")
    throw new Error("rollback")
  })
  assert.throws(() => tx(), /rollback/)
  db.close()

  const again = openDatabaseSync(file)
  const names = (again.prepare("SELECT name FROM animals ORDER BY id").all() as { name: string }[]).map((row) => row.name)
  assert.deepEqual(names, ["Sugar", "Rainy"])
  again.close()

  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as {
    DatabaseSync: new (file: string, options?: { readBigInts?: boolean }) => {
      prepare: (sql: string) => { get: () => { n: number } }
      close: () => void
    }
  }
  const node = new DatabaseSync(file, { readBigInts: false })
  assert.equal(node.prepare("SELECT COUNT(*) AS n FROM animals").get().n, 2)
  node.close()
})

test("sql.js seeds the notebook and reopens it", async () => {
  const { ensureDatabaseReady } = await import("./sqlite")
  await ensureDatabaseReady()
  const { closeDb, listAnimals } = await import("./db")
  const { setViewer } = await import("./user-context")
  setViewer({ userId: 1, email: "roxnwine@gmail.com", role: "owner", sid: "ab".repeat(32), farmName: "Mini Mint Farm" })
  const animals = await listAnimals()
  assert.equal(animals.length, 18)
  assert.ok(animals.some((animal) => animal.name === "Cocoa Puff"))
  assert.equal(animals.find((animal) => animal.name === "Hermonie")?.name, "Hermonie")
  await closeDb()
  const reopened = await listAnimals()
  assert.equal(reopened.length, 18)
  await closeDb()
})
