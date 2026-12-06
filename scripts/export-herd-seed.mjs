import fs from "fs"
import path from "path"
import { createRequire } from "module"

const require = createRequire(import.meta.url)
const { DatabaseSync } = require("node:sqlite")
const root = process.cwd()
const source = process.env.DATABASE_PATH || path.join(root, "data", "herd.sqlite")
const out = path.join(root, "migrations", "0002_seed.sql")
const tables = [
  "meta",
  "species_settings",
  "animals",
  "treatments",
  "vaccines",
  "heats",
  "breedings",
  "hoof_trims",
  "herd_notes",
  "import_log",
  "website_photos",
  "farm_products",
  "farm_favorites",
  "farm_recipes",
]

function sqlValue(value) {
  if (value === null || value === undefined) return "NULL"
  if (typeof value === "number") return Number.isFinite(value) ? String(value) : "NULL"
  if (typeof value === "bigint") return value.toString()
  return "'" + String(value).replaceAll("'", "''") + "'"
}

const db = new DatabaseSync(source, { readOnly: true, readBigInts: false })
db.exec("PRAGMA wal_checkpoint(TRUNCATE)")
const lines = [
  "-- Current herd snapshot. Sessions and login attempts are not copied.",
  "-- Parent ids are filled after every animal exists, because D1 checks foreign keys on each statement.",
]
for (const table of tables) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((column) => column.name)
  const rows = db.prepare(`SELECT * FROM ${table}`).all()
  lines.push(`DELETE FROM ${table};`)
  const insertColumns = table === "animals" ? columns.filter((column) => column !== "sire_animal_id" && column !== "dam_animal_id") : columns
  for (const row of rows) {
    const values = insertColumns.map((column) => sqlValue(row[column]))
    lines.push(`INSERT INTO ${table} (${insertColumns.join(", ")}) VALUES (${values.join(", ")});`)
  }
}
const parents = db.prepare("SELECT id, sire_animal_id, dam_animal_id FROM animals").all()
for (const row of parents) {
  if (row.sire_animal_id == null && row.dam_animal_id == null) continue
  lines.push(
    `UPDATE animals SET sire_animal_id = ${sqlValue(row.sire_animal_id)}, dam_animal_id = ${sqlValue(row.dam_animal_id)} WHERE id = ${sqlValue(row.id)};`,
  )
}
fs.writeFileSync(out, lines.join("\n") + "\n")
const animals = db.prepare("SELECT COUNT(*) AS n FROM animals").get().n
console.log(`Wrote ${out} with ${animals} animals.`)
db.close()
