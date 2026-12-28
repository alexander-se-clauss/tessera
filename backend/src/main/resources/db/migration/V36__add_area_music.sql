-- "custom:<clip id>", "bundled:<id>" or "off". NULL inherits: a map from its group, and a group from the project.
ALTER TABLE map_groups ADD COLUMN music VARCHAR(80);
ALTER TABLE game_map ADD COLUMN music VARCHAR(80);
