-- The table primary key already creates an index on (mode, item_id, observed_at).
-- Remove the identical secondary index to reduce database storage and write overhead.
DROP INDEX IF EXISTS idx_flea_history_lookup;
