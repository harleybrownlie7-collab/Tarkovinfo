-- Shared Tarkov flea market price history
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS flea_price_snapshots (
  mode TEXT NOT NULL CHECK (mode IN ('pve','regular','pvp-season')),
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  short_name TEXT,
  icon_url TEXT,
  price INTEGER NOT NULL CHECK (price > 0),
  avg24h_price INTEGER,
  change48h_percent REAL,
  observed_at INTEGER NOT NULL,
  PRIMARY KEY (mode, item_id, observed_at)
);

CREATE INDEX IF NOT EXISTS idx_flea_history_lookup
  ON flea_price_snapshots (mode, item_id, observed_at);

CREATE INDEX IF NOT EXISTS idx_flea_history_retention
  ON flea_price_snapshots (observed_at);
