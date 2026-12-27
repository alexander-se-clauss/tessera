-- The NPCs that are placed on a map. Events of the type "npc" are independent of them.
ALTER TABLE game_map ADD COLUMN npcs JSONB NOT NULL DEFAULT '[]';
