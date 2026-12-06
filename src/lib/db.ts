import fs from "fs"
import path from "path"
import { SPECIES_DEFAULTS } from "./species"
import { seedFromNotebook } from "./seed-book"
import type { HerdDatabase } from "./sqlite"
import { openDatabaseSync } from "./sqlite"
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

const globalForDb = globalThis as unknown as { herdDb?: HerdDatabase }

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
  const db = openDatabaseSync(file)
  try {
    db.pragma("journal_mode = WAL")
  } catch {
    // sql.js writes the whole database file itself and does not use WAL.
  }
  db.pragma("foreign_keys = ON")
  migrate(db)
  seedIfEmpty(db)
  globalForDb.herdDb = db
  return db
}

function migrate(db: HerdDatabase) {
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
  const columns = db.prepare("PRAGMA table_info(animals)").all() as { name: string }[]
  const names = new Set(columns.map((column) => column.name))
  if (!names.has("buyer")) db.exec("ALTER TABLE animals ADD COLUMN buyer TEXT")
  if (!names.has("sale_price")) db.exec("ALTER TABLE animals ADD COLUMN sale_price TEXT")
  if (!names.has("registered")) db.exec("ALTER TABLE animals ADD COLUMN registered INTEGER")
  if (!names.has("association")) db.exec("ALTER TABLE animals ADD COLUMN association TEXT")
  if (!names.has("registration_number")) db.exec("ALTER TABLE animals ADD COLUMN registration_number TEXT")
  const webColumns = [
    "website_id TEXT",
    "website_published INTEGER NOT NULL DEFAULT 0",
    "website_status TEXT",
    "website_price TEXT",
    "website_description TEXT",
    "website_tags TEXT",
    "website_nickname TEXT",
    "website_sex TEXT",
    "website_last_synced TEXT",
    "website_sync_error TEXT",
    "website_status_before_sale TEXT",
  ]
  for (const column of webColumns) {
    const columnName = column.split(" ")[0]
    if (!names.has(columnName)) db.exec(`ALTER TABLE animals ADD COLUMN ${column}`)
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS website_photos (
      id INTEGER PRIMARY KEY,
      kind TEXT NOT NULL,
      owner_id INTEGER NOT NULL,
      filename TEXT NOT NULL,
      alt TEXT,
      mime TEXT NOT NULL,
      remote_name TEXT,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS farm_products (
      id INTEGER PRIMARY KEY,
      website_id TEXT,
      category TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      size TEXT,
      price TEXT,
      availability TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      description TEXT,
      last_synced TEXT,
      sync_error TEXT
    );
    CREATE TABLE IF NOT EXISTS farm_favorites (
      id INTEGER PRIMARY KEY,
      website_id TEXT,
      name TEXT NOT NULL,
      category TEXT,
      description TEXT,
      link TEXT,
      price_note TEXT,
      last_synced TEXT,
      sync_error TEXT
    );
    CREATE TABLE IF NOT EXISTS farm_recipes (
      id INTEGER PRIMARY KEY,
      website_id TEXT,
      title TEXT NOT NULL,
      slug TEXT NOT NULL,
      summary TEXT,
      prep_time TEXT,
      cook_time TEXT,
      servings TEXT,
      ingredients TEXT,
      steps TEXT,
      notes TEXT,
      tags TEXT,
      date_published TEXT,
      last_synced TEXT,
      sync_error TEXT
    );
  `)
  db.prepare("INSERT INTO meta (key, value) VALUES ('halter_enabled', '0') ON CONFLICT(key) DO NOTHING").run()
  db.prepare("INSERT INTO meta (key, value) VALUES ('mmf_base_url', 'https://minimintfarm.com/api') ON CONFLICT(key) DO NOTHING").run()
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS login_attempts (
      id INTEGER PRIMARY KEY,
      ip TEXT NOT NULL,
      at TEXT NOT NULL
    );
  `)
}

export function halterEnabled(): boolean {
  const row = getDb().prepare("SELECT value FROM meta WHERE key = 'halter_enabled'").get() as { value: string } | undefined
  return row?.value === "1"
}

function seedIfEmpty(db: HerdDatabase) {
  const seeded = db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get() as { value: string } | undefined
  if (seeded?.value === "notebook-v2") return
  const count = db.prepare("SELECT COUNT(*) AS n FROM animals").get() as { n: number }
  if (seeded || count.n > 0) {
    db.exec(`
      DELETE FROM treatments;
      DELETE FROM vaccines;
      DELETE FROM heats;
      DELETE FROM breedings;
      DELETE FROM hoof_trims;
      DELETE FROM herd_notes;
      DELETE FROM import_log;
      UPDATE animals SET sire_animal_id = NULL, dam_animal_id = NULL;
      DELETE FROM animals;
      DELETE FROM meta WHERE key = 'seeded';
    `)
  }
  const run = db.transaction(() => {
    seedFromNotebook(db)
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
