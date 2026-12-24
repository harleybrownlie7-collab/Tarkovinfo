-- Compact per-mode latest-price table.
-- This avoids repeatedly grouping the full seven-day history table for current-price lookups.
CREATE TABLE IF NOT EXISTS flea_latest_prices (
  mode TEXT NOT NULL CHECK (mode IN ('pve','regular','pvp-season')),
  item_id TEXT NOT NULL,
  item_name TEXT NOT NULL,
  short_name TEXT,
  icon_url TEXT,
  price INTEGER NOT NULL CHECK (price > 0),
  avg24h_price INTEGER,
  change48h_percent REAL,
  observed_at INTEGER NOT NULL,
  PRIMARY KEY (mode, item_id)
);


-- Intentionally no historical backfill: the collector seeds this compact table
-- incrementally from the live feed, avoiding a full scan of flea_price_snapshots.
