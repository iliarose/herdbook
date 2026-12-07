CREATE TABLE IF NOT EXISTS butcher_cuts (
  id INTEGER PRIMARY KEY,
  animal_id INTEGER NOT NULL REFERENCES animals(id) ON DELETE CASCADE,
  cut TEXT NOT NULL,
  lb REAL,
  packages INTEGER,
  price TEXT,
  notes TEXT
);

ALTER TABLE animals ADD COLUMN cut_sheet_key TEXT;
ALTER TABLE animals ADD COLUMN cut_sheet_name TEXT;
