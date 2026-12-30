-- The music of fights with ordinary enemies: "custom:<clip id>", "bundled:<id>", or "off" to keep the music of the room.
-- NULL is the one of the project, like in all maps from before.
ALTER TABLE game_map ADD COLUMN fight_music VARCHAR(80);
