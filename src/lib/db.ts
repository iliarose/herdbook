import { SPECIES_DEFAULTS } from "./species"
import { viewerId } from "./user-context"
import { seedFromNotebook } from "./seed-book"
import type { AsyncDb } from "./async-db"
import { openAppDatabase } from "./async-db"
import type {
  Animal,
  ButcherCut,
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

const globalForDb = globalThis as unknown as { herdDb?: Promise<AsyncDb> }

export async function closeDb() {
  if (globalForDb.herdDb) {
    const db = await globalForDb.herdDb
    await db.close()
    globalForDb.herdDb = undefined
  }
}

export function getDb() {
  if (!globalForDb.herdDb) {
    globalForDb.herdDb = openHerd().catch((error) => {
      globalForDb.herdDb = undefined
      throw error
    })
  }
  return globalForDb.herdDb
}

async function openHerd() {
  const db = await openAppDatabase()
  try {
    await db.pragma("journal_mode = WAL")
  } catch {
    // sql.js writes the file itself. D1 ignores journal mode.
  }
  await db.pragma("foreign_keys = ON")
  await migrate(db)
  await seedIfEmpty(db)
  return db
}

async function migrate(db: AsyncDb) {
  await db.exec(`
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

  const columns = await db.prepare("PRAGMA table_info(animals)").all() as { name: string }[]
  const names = new Set(columns.map((column) => column.name))
  if (!names.has("buyer")) await db.exec("ALTER TABLE animals ADD COLUMN buyer TEXT")
  if (!names.has("sale_price")) await db.exec("ALTER TABLE animals ADD COLUMN sale_price TEXT")
  if (!names.has("registered")) await db.exec("ALTER TABLE animals ADD COLUMN registered INTEGER")
  if (!names.has("association")) await db.exec("ALTER TABLE animals ADD COLUMN association TEXT")
  if (!names.has("registration_number")) await db.exec("ALTER TABLE animals ADD COLUMN registration_number TEXT")
  if (!names.has("death_cause")) await db.exec("ALTER TABLE animals ADD COLUMN death_cause TEXT")
  if (!names.has("death_cause_detail")) await db.exec("ALTER TABLE animals ADD COLUMN death_cause_detail TEXT")
  if (!names.has("butcher_name")) await db.exec("ALTER TABLE animals ADD COLUMN butcher_name TEXT")
  if (!names.has("live_weight")) await db.exec("ALTER TABLE animals ADD COLUMN live_weight TEXT")
  if (!names.has("hanging_weight")) await db.exec("ALTER TABLE animals ADD COLUMN hanging_weight TEXT")
  if (!names.has("meat_lb")) await db.exec("ALTER TABLE animals ADD COLUMN meat_lb REAL")
  if (!names.has("meat_cuts")) await db.exec("ALTER TABLE animals ADD COLUMN meat_cuts TEXT")
  if (!names.has("processing_cost")) await db.exec("ALTER TABLE animals ADD COLUMN processing_cost TEXT")
  if (!names.has("cut_sheet_key")) await db.exec("ALTER TABLE animals ADD COLUMN cut_sheet_key TEXT")
  if (!names.has("cut_sheet_name")) await db.exec("ALTER TABLE animals ADD COLUMN cut_sheet_name TEXT")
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
    if (!names.has(columnName)) await db.exec(`ALTER TABLE animals ADD COLUMN ${column}`)
  }
  await db.exec(`
    CREATE TABLE IF NOT EXISTS butcher_cuts (
      id INTEGER PRIMARY KEY,
      animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
      cut TEXT NOT NULL,
      lb REAL,
      packages INTEGER,
      price TEXT,
      notes TEXT
    );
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
  await db.prepare("INSERT INTO meta (key, value) VALUES ('halter_enabled', '0') ON CONFLICT(key) DO NOTHING").run()
  await db.prepare("INSERT INTO meta (key, value) VALUES ('mmf_base_url', 'https://minimintfarm.com/api') ON CONFLICT(key) DO NOTHING").run()
  await db.exec(`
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
  await migrateUsers(db)
}

async function columnNames(db: AsyncDb, table: string) {
  const columns = await db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  return new Set(columns.map((column) => column.name))
}

async function addUserColumn(db: AsyncDb, table: string) {
  const names = await columnNames(db, table)
  if (names.size && !names.has("user_id")) {
    await db.exec(`ALTER TABLE ${table} ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1`)
  }
}

export async function ensureUserDefaults(db: AsyncDb, userId: number) {
  const insert = db.prepare(`
    INSERT INTO species_settings (user_id, species, cycle_days, gestation_days, hoof_interval_days, halter_start_age_days)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(user_id, species) DO NOTHING
  `)
  for (const [species, values] of Object.entries(SPECIES_DEFAULTS)) {
    await insert.run(userId, species, values.cycle_days, values.gestation_days, values.hoof_interval_days, values.halter_start_age_days)
  }
  await db.prepare("INSERT INTO user_settings (user_id, key, value) VALUES (?, 'halter_enabled', '0') ON CONFLICT(user_id, key) DO NOTHING").run(userId)
}

async function migrateUsers(db: AsyncDb) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      farm_name TEXT,
      password_hash TEXT,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `)
  await db.prepare(`
    INSERT OR IGNORE INTO users (id, email, farm_name, password_hash, role, created_at)
    VALUES (1, 'roxnwine@gmail.com', 'Mini Mint Farm', NULL, 'owner', '2026-12-30T00:00:00.000Z')
  `).run()
  for (const table of ["animals", "treatments", "vaccines", "heats", "breedings", "hoof_trims", "herd_notes", "import_log", "website_photos", "butcher_cuts", "farm_products", "farm_favorites", "farm_recipes", "sessions"]) {
    await addUserColumn(db, table)
  }
  const settingColumns = await columnNames(db, "species_settings")
  if (settingColumns.size && !settingColumns.has("user_id")) {
    await db.exec(`
      CREATE TABLE species_settings_new (
        user_id INTEGER NOT NULL,
        species TEXT NOT NULL,
        cycle_days INTEGER NOT NULL,
        gestation_days INTEGER NOT NULL,
        hoof_interval_days INTEGER NOT NULL,
        halter_start_age_days INTEGER NOT NULL,
        PRIMARY KEY (user_id, species)
      )
    `)
    await db.exec(`
      INSERT INTO species_settings_new (user_id, species, cycle_days, gestation_days, hoof_interval_days, halter_start_age_days)
      SELECT 1, species, cycle_days, gestation_days, hoof_interval_days, halter_start_age_days FROM species_settings
    `)
    await db.exec("DROP TABLE species_settings")
    await db.exec("ALTER TABLE species_settings_new RENAME TO species_settings")
  }
  await db.exec(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id INTEGER NOT NULL,
      key TEXT NOT NULL,
      value TEXT NOT NULL,
      PRIMARY KEY (user_id, key)
    )
  `)
  const halter = await db.prepare("SELECT value FROM meta WHERE key = 'halter_enabled'").get() as { value: string } | undefined
  await db.prepare("INSERT OR IGNORE INTO user_settings (user_id, key, value) VALUES (1, 'halter_enabled', ?)").run(halter?.value === "1" ? "1" : "0")
  await ensureUserDefaults(db, 1)
  await db.exec("CREATE INDEX IF NOT EXISTS animals_user_id ON animals (user_id)")
}

export async function halterEnabled(userId?: number): Promise<boolean> {
  userId = await viewerId(userId)
  const row = await (await getDb()).prepare("SELECT value FROM user_settings WHERE user_id = ? AND key = 'halter_enabled'").get(userId) as { value: string } | undefined
  return row?.value === "1"
}

async function seedIfEmpty(db: AsyncDb) {
  const seeded = await db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get() as { value: string } | undefined
  if (seeded?.value === "notebook-v2") return
  const count = await db.prepare("SELECT COUNT(*) AS n FROM animals").get() as { n: number }
  if (seeded || count.n > 0) {
    await db.exec(`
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
  const run = db.transaction(async () => {
    await seedFromNotebook(db)
  })
  await run()
}

export async function listSettings(userId?: number): Promise<SpeciesSetting[]> {
  userId = await viewerId(userId)
  return await (await getDb()).prepare("SELECT * FROM species_settings WHERE user_id = ? ORDER BY species").all(userId) as SpeciesSetting[]
}

export async function settingFor(species: Species, userId?: number): Promise<SpeciesSetting> {
  userId = await viewerId(userId)
  const row = await (await getDb()).prepare("SELECT * FROM species_settings WHERE user_id = ? AND species = ?").get(userId, species) as SpeciesSetting | undefined
  if (!row) throw new Error(`Missing settings for ${species}`)
  return row
}

export async function listAnimals(userId?: number): Promise<Animal[]> {
  userId = await viewerId(userId)
  return await (await getDb()).prepare("SELECT * FROM animals WHERE user_id = ? ORDER BY name COLLATE NOCASE").all(userId) as Animal[]
}

export async function getAnimal(id: number, userId?: number): Promise<Animal | undefined> {
  userId = await viewerId(userId)
  return await (await getDb()).prepare("SELECT * FROM animals WHERE id = ? AND user_id = ?").get(id, userId) as Animal | undefined
}

export async function findAnimalsByName(name: string, species?: Species, userId?: number): Promise<Animal[]> {
  userId = await viewerId(userId)
  if (species) {
    return await (await getDb())
      .prepare("SELECT * FROM animals WHERE user_id = ? AND lower(name) = lower(?) AND species = ? ORDER BY id")
      .all(userId, name, species) as Animal[]
  }
  return await (await getDb()).prepare("SELECT * FROM animals WHERE user_id = ? AND lower(name) = lower(?) ORDER BY id").all(userId, name) as Animal[]
}

export async function listTreatments(animalId?: number, userId?: number): Promise<Treatment[]> {
  userId = await viewerId(userId)
  if (animalId) {
    return await (await getDb()).prepare("SELECT * FROM treatments WHERE user_id = ? AND animal_id = ? ORDER BY given_on DESC, id DESC").all(userId, animalId) as Treatment[]
  }
  return await (await getDb()).prepare("SELECT * FROM treatments WHERE user_id = ? ORDER BY given_on DESC, id DESC").all(userId) as Treatment[]
}

export async function listVaccines(animalId?: number, userId?: number): Promise<Vaccine[]> {
  userId = await viewerId(userId)
  if (animalId) {
    return await (await getDb()).prepare("SELECT * FROM vaccines WHERE user_id = ? AND animal_id = ? ORDER BY given_on DESC, id DESC").all(userId, animalId) as Vaccine[]
  }
  return await (await getDb()).prepare("SELECT * FROM vaccines WHERE user_id = ? ORDER BY given_on DESC, id DESC").all(userId) as Vaccine[]
}

export async function listHeats(animalId?: number, userId?: number): Promise<Heat[]> {
  userId = await viewerId(userId)
  if (animalId) {
    return await (await getDb()).prepare("SELECT * FROM heats WHERE user_id = ? AND animal_id = ? ORDER BY observed_on DESC, id DESC").all(userId, animalId) as Heat[]
  }
  return await (await getDb()).prepare("SELECT * FROM heats WHERE user_id = ? ORDER BY observed_on DESC, id DESC").all(userId) as Heat[]
}

export async function listBreedings(animalId?: number, userId?: number): Promise<Breeding[]> {
  userId = await viewerId(userId)
  if (animalId) {
    return await (await getDb()).prepare("SELECT * FROM breedings WHERE user_id = ? AND animal_id = ? ORDER BY bred_on DESC, id DESC").all(userId, animalId) as Breeding[]
  }
  return await (await getDb()).prepare("SELECT * FROM breedings WHERE user_id = ? ORDER BY bred_on DESC, id DESC").all(userId) as Breeding[]
}

export async function listHooves(animalId?: number, userId?: number): Promise<HoofTrim[]> {
  userId = await viewerId(userId)
  if (animalId) {
    return await (await getDb()).prepare("SELECT * FROM hoof_trims WHERE user_id = ? AND animal_id = ? ORDER BY trimmed_on DESC, id DESC").all(userId, animalId) as HoofTrim[]
  }
  return await (await getDb()).prepare("SELECT * FROM hoof_trims WHERE user_id = ? ORDER BY trimmed_on DESC, id DESC").all(userId) as HoofTrim[]
}

export async function listNotes(animalId?: number, userId?: number): Promise<HerdNote[]> {
  userId = await viewerId(userId)
  if (animalId) {
    return await (await getDb()).prepare("SELECT * FROM herd_notes WHERE user_id = ? AND animal_id = ? ORDER BY year DESC, id DESC").all(userId, animalId) as HerdNote[]
  }
  return await (await getDb()).prepare("SELECT * FROM herd_notes WHERE user_id = ? ORDER BY year DESC, id DESC").all(userId) as HerdNote[]
}

export async function listButcherCuts(animalId: number, userId?: number): Promise<ButcherCut[]> {
  userId = await viewerId(userId)
  const animal = await getAnimal(animalId, userId)
  if (!animal) return []
  return (await (await getDb()).prepare("SELECT * FROM butcher_cuts WHERE user_id = ? AND animal_id = ? ORDER BY id").all(userId, animalId)) as ButcherCut[]
}

export async function listImportLog(userId?: number): Promise<ImportLogEntry[]> {
  userId = await viewerId(userId)
  return await (await getDb()).prepare("SELECT * FROM import_log WHERE user_id = ? ORDER BY id").all(userId) as ImportLogEntry[]
}

export function nowStamp() {
  return new Date().toISOString()
}
