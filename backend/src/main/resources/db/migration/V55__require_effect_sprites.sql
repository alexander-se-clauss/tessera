-- A destruction effect always uses an effect sprite. Before there were effect sprites, a tile could use a character sprite.
-- An effect copy would need a copy of the image file, so such a tile stops the migration. References to deleted sprites stay.
DO $$
DECLARE
    tile RECORD;
BEGIN
    SELECT tileset.id, tileset.name, item.content ->> 'name' AS group_name, settings.key AS tile_id, sprite.name AS sprite INTO tile
    FROM tileset
    CROSS JOIN jsonb_array_elements(CASE WHEN jsonb_typeof(editor_groups) = 'array' THEN editor_groups ELSE '[]' END) AS item (content)
    CROSS JOIN jsonb_each(CASE WHEN jsonb_typeof(item.content #> '{metadata,tileOverrides}') = 'object'
        THEN item.content #> '{metadata,tileOverrides}' ELSE '{}' END) AS settings
    JOIN tileset AS sprite ON sprite.id::text = settings.value #>> '{contactReactions,destructionEffect,spriteId}'
    WHERE sprite.asset_type = 'CHARACTER' AND sprite.metadata ->> 'category' IS DISTINCT FROM 'effect'
    ORDER BY tileset.id, group_name, tile_id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'tileset % "%", group "%", tile %: its destruction effect uses the character sprite "%". Choose an effect sprite in Reactions first.',
            tile.id, tile.name, tile.group_name, tile.tile_id, tile.sprite;
    END IF;
END $$;
