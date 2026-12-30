CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  farm_name TEXT,
  password_hash TEXT,
  role TEXT NOT NULL,
  created_at TEXT NOT NULL
);

INSERT OR IGNORE INTO users (id, email, farm_name, password_hash, role, created_at)
VALUES (1, 'roxnwine@gmail.com', 'Mini Mint Farm', NULL, 'owner', '2026-12-30T00:00:00.000Z');

ALTER TABLE animals ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE treatments ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE vaccines ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE heats ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE breedings ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE hoof_trims ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE herd_notes ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE import_log ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE website_photos ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE butcher_cuts ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE farm_products ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE farm_favorites ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE farm_recipes ADD COLUMN user_id INTEGER NOT NULL DEFAULT 1;
ALTER TABLE sessions ADD COLUMN user_id INTEGER;

CREATE TABLE species_settings_new (
  user_id INTEGER NOT NULL,
  species TEXT NOT NULL,
  cycle_days INTEGER NOT NULL,
  gestation_days INTEGER NOT NULL,
  hoof_interval_days INTEGER NOT NULL,
  halter_start_age_days INTEGER NOT NULL,
  PRIMARY KEY (user_id, species)
);

INSERT INTO species_settings_new (user_id, species, cycle_days, gestation_days, hoof_interval_days, halter_start_age_days)
SELECT 1, species, cycle_days, gestation_days, hoof_interval_days, halter_start_age_days FROM species_settings;

DROP TABLE species_settings;
ALTER TABLE species_settings_new RENAME TO species_settings;

CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER NOT NULL,
  key TEXT NOT NULL,
  value TEXT NOT NULL,
  PRIMARY KEY (user_id, key)
);

INSERT OR IGNORE INTO user_settings (user_id, key, value)
SELECT 1, 'halter_enabled', value FROM meta WHERE key = 'halter_enabled';

CREATE INDEX IF NOT EXISTS animals_user_id ON animals (user_id);
