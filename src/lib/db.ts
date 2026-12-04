import fs from "fs"
import path from "path"
import Database from "better-sqlite3"
import { SPECIES_DEFAULTS } from "./species"
import { SEED_ANIMALS, SEED_LOG } from "./seed-data"
import type {
  Animal,
  Breeding,
  Heat,
  HerdNote,
  HoofTrim,
  ImportLogEntry,
  Species,
  SpeciesSetting,
  Treatment,
  Vaccine,
} from "./types"

const globalForDb = globalThis as unknown as { herdDb?: Database.Database }

function databasePath() {
  return process.env.DATABASE_PATH || path.join(process.cwd(), "data", "herd.sqlite")
}

export function closeDb() {
  if (globalForDb.herdDb) {
    globalForDb.herdDb.close()
    globalForDb.herdDb = undefined
  }
}

export function getDb() {
  if (globalForDb.herdDb) return globalForDb.herdDb
  const file = databasePath()
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new Database(file)
  db.pragma("journal_mode = WAL")
  db.pragma("foreign_keys = ON")
  migrate(db)
  seedIfEmpty(db)
  globalForDb.herdDb = db
  return db
}

function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS species_settings (
      species TEXT PRIMARY KEY,
      cycle_days INTEGER NOT NULL,
      gestation_days INTEGER NOT NULL,
      hoof_interval_days INTEGER NOT NULL,
      halter_start_age_days INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS animals (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      tag TEXT,
      species TEXT NOT NULL,
      sex TEXT NOT NULL DEFAULT 'unknown',
      breed TEXT,
      birth_date TEXT,
      birth_height_in REAL,
      birth_weight TEXT,
      color_notes TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      status_date TEXT,
      status_notes TEXT,
      a2_status TEXT,
      polled_status TEXT,
      no_vaccines INTEGER NOT NULL DEFAULT 0,
      sire_animal_id INTEGER REFERENCES animals(id) ON DELETE SET NULL,
      sire_name TEXT,
      dam_animal_id INTEGER REFERENCES animals(id) ON DELETE SET NULL,
      dam_name TEXT,
      current_height_in REAL,
      notes TEXT,
      halter_status TEXT NOT NULL DEFAULT 'not_started',
      halter_age_days INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS treatments (
      id INTEGER PRIMARY KEY,
      animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      dose TEXT,
      given_on TEXT NOT NULL,
      route TEXT,
      notes TEXT,
      withdrawal_date TEXT
    );

    CREATE TABLE IF NOT EXISTS vaccines (
      id INTEGER PRIMARY KEY,
      animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      given_on TEXT NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS heats (
      id INTEGER PRIMARY KEY,
      animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      observed_on TEXT NOT NULL,
      cycle_days INTEGER NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS breedings (
      id INTEGER PRIMARY KEY,
      animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      bred_on TEXT,
      sire_animal_id INTEGER REFERENCES animals(id) ON DELETE SET NULL,
      sire_name TEXT,
      gestation_days INTEGER,
      notes TEXT,
      actual_birth_date TEXT,
      outcome TEXT
    );

    CREATE TABLE IF NOT EXISTS hoof_trims (
      id INTEGER PRIMARY KEY,
      animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      trimmed_on TEXT NOT NULL,
      interval_days INTEGER NOT NULL,
      notes TEXT
    );

    CREATE TABLE IF NOT EXISTS herd_notes (
      id INTEGER PRIMARY KEY,
      animal_id INTEGER REFERENCES animals(id) ON DELETE CASCADE,
      year INTEGER,
      note TEXT NOT NULL,
      source TEXT
    );

    CREATE TABLE IF NOT EXISTS import_log (
      id INTEGER PRIMARY KEY,
      kind TEXT NOT NULL,
      detail TEXT NOT NULL
    );
  `)

  const insertSetting = db.prepare(`
    INSERT INTO species_settings (species, cycle_days, gestation_days, hoof_interval_days, halter_start_age_days)
    VALUES (@species, @cycle_days, @gestation_days, @hoof_interval_days, @halter_start_age_days)
    ON CONFLICT(species) DO NOTHING
  `)
  const seedSettings = db.transaction(() => {
    for (const [species, values] of Object.entries(SPECIES_DEFAULTS)) {
      insertSetting.run({ species, ...values })
    }
  })
  seedSettings()
}

function seedIfEmpty(db: Database.Database) {
  const seeded = db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get() as { value: string } | undefined
  if (seeded) return
  const count = db.prepare("SELECT COUNT(*) AS n FROM animals").get() as { n: number }
  if (count.n > 0) {
    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', 'existing')").run()
    return
  }

  const now = new Date().toISOString()
  const insert = db.prepare(`
    INSERT INTO animals (
      name, species, sex, status, status_notes, birth_date, current_height_in, notes, created_at, updated_at
    ) VALUES (
      @name, @species, @sex, @status, @status_notes, @birth_date, @current_height_in, @notes, @created_at, @updated_at
    )
  `)
  const linkDam = db.prepare(`
    UPDATE animals
    SET dam_animal_id = @dam_id, dam_name = @dam_name
    WHERE id = @id
  `)

  const run = db.transaction(() => {
    const ids = new Map<string, number>()
    for (const animal of SEED_ANIMALS) {
      const result = insert.run({
        name: animal.name,
        species: animal.species,
        sex: animal.sex,
        status: animal.status,
        status_notes: animal.statusNotes ?? null,
        birth_date: animal.birthDate ?? null,
        current_height_in: animal.currentHeight ?? null,
        notes: animal.notes ?? null,
        created_at: now,
        updated_at: now,
      })
      ids.set(animal.name.toLowerCase(), Number(result.lastInsertRowid))
    }
    for (const animal of SEED_ANIMALS) {
      if (!animal.damName) continue
      const damId = ids.get(animal.damName.toLowerCase())
      const id = ids.get(animal.name.toLowerCase())
      if (!damId || !id) continue
      linkDam.run({ dam_id: damId, dam_name: animal.damName, id })
    }
    const nessie = ids.get("nessie")
    if (nessie) {
      db.prepare(`
        INSERT INTO breedings (animal_id, bred_on, sire_name, notes, outcome)
        VALUES (?, NULL, 'charis', ?, 'gave birth')
      `).run(
        nessie,
        "Charolais. Bred through the fence. No breeding date was written down, so no due date is estimated.",
      )
    }
    const log = db.prepare("INSERT INTO import_log (kind, detail) VALUES (?, ?)")
    for (const entry of SEED_LOG) log.run(entry.kind, entry.detail)
    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', 'request-text')").run()
  })
  run()
}

export function listSettings(): SpeciesSetting[] {
  return getDb().prepare("SELECT * FROM species_settings ORDER BY species").all() as SpeciesSetting[]
}

export function settingFor(species: Species): SpeciesSetting {
  const row = getDb().prepare("SELECT * FROM species_settings WHERE species = ?").get(species) as SpeciesSetting | undefined
  if (!row) throw new Error(`Missing settings for ${species}`)
  return row
}

export function listAnimals(): Animal[] {
  return getDb().prepare("SELECT * FROM animals ORDER BY name COLLATE NOCASE").all() as Animal[]
}

export function getAnimal(id: number): Animal | undefined {
  return getDb().prepare("SELECT * FROM animals WHERE id = ?").get(id) as Animal | undefined
}

export function findAnimalsByName(name: string, species?: Species): Animal[] {
  if (species) {
    return getDb()
      .prepare("SELECT * FROM animals WHERE lower(name) = lower(?) AND species = ? ORDER BY id")
      .all(name, species) as Animal[]
  }
  return getDb().prepare("SELECT * FROM animals WHERE lower(name) = lower(?) ORDER BY id").all(name) as Animal[]
}

export function listTreatments(animalId?: number): Treatment[] {
  if (animalId) {
    return getDb().prepare("SELECT * FROM treatments WHERE animal_id = ? ORDER BY given_on DESC, id DESC").all(animalId) as Treatment[]
  }
  return getDb().prepare("SELECT * FROM treatments ORDER BY given_on DESC, id DESC").all() as Treatment[]
}

export function listVaccines(animalId?: number): Vaccine[] {
  if (animalId) {
    return getDb().prepare("SELECT * FROM vaccines WHERE animal_id = ? ORDER BY given_on DESC, id DESC").all(animalId) as Vaccine[]
  }
  return getDb().prepare("SELECT * FROM vaccines ORDER BY given_on DESC, id DESC").all() as Vaccine[]
}

export function listHeats(animalId?: number): Heat[] {
  if (animalId) {
    return getDb().prepare("SELECT * FROM heats WHERE animal_id = ? ORDER BY observed_on DESC, id DESC").all(animalId) as Heat[]
  }
  return getDb().prepare("SELECT * FROM heats ORDER BY observed_on DESC, id DESC").all() as Heat[]
}

export function listBreedings(animalId?: number): Breeding[] {
  if (animalId) {
    return getDb().prepare("SELECT * FROM breedings WHERE animal_id = ? ORDER BY bred_on DESC, id DESC").all(animalId) as Breeding[]
  }
  return getDb().prepare("SELECT * FROM breedings ORDER BY bred_on DESC, id DESC").all() as Breeding[]
}

export function listHooves(animalId?: number): HoofTrim[] {
  if (animalId) {
    return getDb().prepare("SELECT * FROM hoof_trims WHERE animal_id = ? ORDER BY trimmed_on DESC, id DESC").all(animalId) as HoofTrim[]
  }
  return getDb().prepare("SELECT * FROM hoof_trims ORDER BY trimmed_on DESC, id DESC").all() as HoofTrim[]
}

export function listNotes(animalId?: number): HerdNote[] {
  if (animalId) {
    return getDb().prepare("SELECT * FROM herd_notes WHERE animal_id = ? ORDER BY year DESC, id DESC").all(animalId) as HerdNote[]
  }
  return getDb().prepare("SELECT * FROM herd_notes ORDER BY year DESC, id DESC").all() as HerdNote[]
}

export function listImportLog(): ImportLogEntry[] {
  return getDb().prepare("SELECT * FROM import_log ORDER BY id").all() as ImportLogEntry[]
}

export function nowStamp() {
  return new Date().toISOString()
}
