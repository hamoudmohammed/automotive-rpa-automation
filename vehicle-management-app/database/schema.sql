CREATE TABLE IF NOT EXISTS vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  hersteller TEXT NOT NULL,
  modell TEXT NOT NULL,
  baujahr INTEGER NOT NULL,
  kennzeichen TEXT NOT NULL,
  kilometerstand INTEGER NOT NULL,
  preis REAL NOT NULL,
  vin TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_vehicles_vin ON vehicles(vin);
CREATE INDEX IF NOT EXISTS idx_vehicles_hersteller ON vehicles(hersteller);
