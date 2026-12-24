-- Remove the retired Behind Enemy Lines mini-game account and save data.
-- This migration intentionally leaves all flea-market tables untouched.
PRAGMA foreign_keys = ON;

DROP TABLE IF EXISTS game_sessions;
DROP TABLE IF EXISTS game_saves;
DROP TABLE IF EXISTS game_auth_limits;
DROP TABLE IF EXISTS game_users;
