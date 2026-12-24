-- Counts the changes of a map, so that an update based on an outdated version can be rejected
ALTER TABLE game_map ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
