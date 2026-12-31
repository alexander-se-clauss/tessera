-- The hitbox of a tile is always in pixels. Before TESS-310, the editor stored it in the 16 x 16 cells of the collision mask.
-- Such a box is the one around the mask of the tile or, without a mask, a default of that time. With 16 px, both are the same.

/* A box in cells as pixels, rounded outwards. */
CREATE FUNCTION pg_temp.in_pixels(box jsonb, tile_width int, tile_height int) RETURNS jsonb LANGUAGE sql AS $$
    SELECT jsonb_build_object('offsetX', start_x, 'offsetY', start_y, 'width', end_x - start_x, 'height', end_y - start_y)
    FROM (SELECT
        floor((box ->> 'offsetX')::numeric * tile_width / 16) AS start_x,
        floor((box ->> 'offsetY')::numeric * tile_height / 16) AS start_y,
        ceil(((box ->> 'offsetX')::numeric + (box ->> 'width')::numeric) * tile_width / 16) AS end_x,
        ceil(((box ->> 'offsetY')::numeric + (box ->> 'height')::numeric) * tile_height / 16) AS end_y) AS edges
$$;

/* The box around the solid cells of a mask in cells, or null without solid cells. */
CREATE FUNCTION pg_temp.box_of_mask(mask jsonb) RETURNS jsonb LANGUAGE sql AS $$
    SELECT CASE WHEN count(*) > 0 THEN
        jsonb_build_object('offsetX', min(x) - 1, 'offsetY', min(y) - 1, 'width', max(x) - min(x) + 1, 'height', max(y) - min(y) + 1) END
    FROM jsonb_array_elements(mask) WITH ORDINALITY AS mask_rows (cells, y),
        jsonb_array_elements(CASE WHEN jsonb_typeof(cells) = 'array' THEN cells ELSE '[]' END) WITH ORDINALITY AS mask_cells (cell, x)
    WHERE cell = 'true' AND x <= 16 AND y <= 16
$$;

DO $$
DECLARE
    setting RECORD;
    pixels jsonb;
BEGIN
    FOR setting IN
        SELECT tileset.id, tileset.name, tile_width, tile_height, item.content ->> 'name' AS group_name, tile.key AS tile_id,
            ARRAY[(item.position - 1)::text, 'metadata', field, tile.key, 'hitbox'] AS path,
            tile.value -> 'hitbox' AS hitbox,
            CASE WHEN jsonb_typeof(tile.value -> 'collisionMask') = 'array' AND tile.value -> 'collisionMask' <> '[]' THEN tile.value -> 'collisionMask' END AS mask
        FROM tileset
        CROSS JOIN jsonb_array_elements(CASE WHEN jsonb_typeof(editor_groups) = 'array' THEN editor_groups ELSE '[]' END) WITH ORDINALITY AS item (content, position)
        CROSS JOIN unnest(ARRAY['tileOverrides', 'unresolvedTileOverrides']) AS field
        CROSS JOIN jsonb_each(CASE WHEN jsonb_typeof(item.content #> ARRAY['metadata', field]) = 'object'
            THEN item.content #> ARRAY['metadata', field] ELSE '{}' END) AS tile
        WHERE (tile_width <> 16 OR tile_height <> 16) AND jsonb_typeof(tile.value -> 'hitbox') = 'object'
        ORDER BY tileset.id, item.position, field, tile.key
    LOOP
        IF setting.mask IS NOT NULL THEN
            -- The editor always stores the mask and its box together, so the mask shows the unit.
            CONTINUE WHEN (setting.hitbox @> pg_temp.box_of_mask(setting.mask)) IS NOT TRUE;
        ELSE
            CONTINUE WHEN NOT (setting.hitbox @> '{"offsetX": 0, "offsetY": 0, "width": 16, "height": 16}'
                OR setting.hitbox @> '{"offsetX": 0, "offsetY": 12, "width": 16, "height": 4}'
                OR setting.hitbox @> '{"offsetX": 2, "offsetY": 6, "width": 12, "height": 10}');
        END IF;
        pixels := pg_temp.in_pixels(setting.hitbox, setting.tile_width, setting.tile_height);
        CONTINUE WHEN setting.hitbox @> pixels;
        -- Pixels are only excluded if the box is larger than the tile.
        IF setting.mask IS NULL
            AND (setting.hitbox ->> 'offsetX')::numeric + (setting.hitbox ->> 'width')::numeric <= setting.tile_width
            AND (setting.hitbox ->> 'offsetY')::numeric + (setting.hitbox ->> 'height')::numeric <= setting.tile_height THEN
            RAISE EXCEPTION 'tileset % "%", group "%", tile %: the hitbox % can be in pixels or in cells of the collision mask. Choose the collision of the tile again.',
                setting.id, setting.name, setting.group_name, setting.tile_id, setting.hitbox;
        END IF;
        -- updated_at stays, because it decides the order of the tilesets.
        UPDATE tileset SET editor_groups = jsonb_set(editor_groups, setting.path, pixels) WHERE id = setting.id;
    END LOOP;
END $$;

DROP FUNCTION pg_temp.box_of_mask(jsonb);
DROP FUNCTION pg_temp.in_pixels(jsonb, int, int);
