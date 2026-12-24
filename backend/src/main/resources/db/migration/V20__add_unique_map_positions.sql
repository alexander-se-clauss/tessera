-- Simultaneous requests could mark several groups as overworld. The oldest one keeps the mark.
UPDATE map_groups SET is_overworld = FALSE
WHERE is_overworld AND id NOT IN (
    SELECT DISTINCT ON (project_id) id FROM map_groups
    WHERE is_overworld
    ORDER BY project_id, created_at, id
);

-- They could also put several maps on one cell. The map that was changed last keeps it, because the preview already
-- used that one. The others stay in the group without a position.
UPDATE game_map SET grid_col = NULL, grid_row = NULL
WHERE map_group_id IS NOT NULL AND grid_col IS NOT NULL AND grid_row IS NOT NULL AND id NOT IN (
    SELECT DISTINCT ON (map_group_id, grid_col, grid_row) id FROM game_map
    WHERE map_group_id IS NOT NULL AND grid_col IS NOT NULL AND grid_row IS NOT NULL
    ORDER BY map_group_id, grid_col, grid_row, updated_at DESC, id DESC
);

CREATE UNIQUE INDEX map_groups_one_overworld ON map_groups (project_id) WHERE is_overworld;
CREATE UNIQUE INDEX game_map_one_per_cell ON game_map (map_group_id, grid_col, grid_row);
