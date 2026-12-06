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
  updated_at TEXT NOT NULL,
  buyer TEXT,
  sale_price TEXT,
  registered INTEGER,
  association TEXT,
  registration_number TEXT,
  website_id TEXT,
  website_published INTEGER NOT NULL DEFAULT 0,
  website_status TEXT,
  website_price TEXT,
  website_description TEXT,
  website_tags TEXT,
  website_nickname TEXT,
  website_sex TEXT,
  website_last_synced TEXT,
  website_sync_error TEXT,
  website_status_before_sale TEXT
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
