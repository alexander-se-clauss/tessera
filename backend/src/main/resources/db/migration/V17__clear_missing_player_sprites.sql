UPDATE project p
SET player_config = NULL
WHERE p.player_config IS NOT NULL
  AND NOT EXISTS (
      SELECT 1 FROM tileset t
      WHERE t.project_id = p.id
        AND t.id::text = p.player_config ->> 'spriteId'
        AND upper(t.asset_type) = 'CHARACTER'
  );
