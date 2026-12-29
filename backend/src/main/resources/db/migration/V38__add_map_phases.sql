-- What each named story phase changes in the placements of the map, in the order of the story:
-- [{"phaseId": "<uuid>", "objects": edits, "enemies": edits, "npcs": edits}]
-- with edits = {"added": [placement], "changed": [{"id": "<uuid>", "fields": {"facing": "up"}}], "removed": ["<uuid>"]}.
-- The columns objects, enemies and npcs are the built-in phase "Standard".
ALTER TABLE game_map ADD COLUMN phases jsonb NOT NULL DEFAULT '[]';
