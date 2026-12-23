UPDATE project p
SET entry_point = NULL
WHERE p.entry_point IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM game_map m
      WHERE m.project_id = p.id AND m.id::text = p.entry_point ->> 'mapId'
  );
