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

INSERT INTO flea_latest_prices
  (mode,item_id,item_name,short_name,icon_url,price,avg24h_price,change48h_percent,observed_at)
SELECT s.mode,s.item_id,s.item_name,s.short_name,s.icon_url,s.price,s.avg24h_price,s.change48h_percent,s.observed_at
FROM flea_price_snapshots s
JOIN (
  SELECT mode,item_id,MAX(observed_at) AS observed_at
  FROM flea_price_snapshots
  GROUP BY mode,item_id
) latest
ON latest.mode=s.mode AND latest.item_id=s.item_id AND latest.observed_at=s.observed_at
WHERE 1
ON CONFLICT(mode,item_id) DO UPDATE SET
  item_name=excluded.item_name,
  short_name=excluded.short_name,
  icon_url=excluded.icon_url,
  price=excluded.price,
  avg24h_price=excluded.avg24h_price,
  change48h_percent=excluded.change48h_percent,
  observed_at=excluded.observed_at
WHERE excluded.observed_at > flea_latest_prices.observed_at;
