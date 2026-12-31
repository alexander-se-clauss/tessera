-- The frames of an animated tile are only stored in "frameSlots" of its slot. The list "animationFrames" in the settings of the
-- tile and the number "frameCount" of the slot repeated them, and nothing reads them.

-- A frame belongs to its tile. If it is a tile of a group as well, one of both would be lost with the next change.
DO $$
DECLARE
    shared RECORD;
BEGIN
    SELECT tileset.id, tileset.name, item.content ->> 'name' AS group_name, tile.slot, frame.slot AS frame_slot INTO shared
    FROM tileset
    CROSS JOIN jsonb_each(CASE WHEN jsonb_typeof(tile_map) = 'object' THEN tile_map ELSE '{}' END) AS tile (slot, content)
    CROSS JOIN LATERAL (
        SELECT concat(position ->> 'col', ',', position ->> 'row') AS slot
        FROM jsonb_array_elements(CASE WHEN tile.content -> 'animated' = 'true' AND jsonb_typeof(tile.content -> 'frameSlots') = 'array'
            THEN tile.content -> 'frameSlots' ELSE '[]' END) AS position
    ) AS frame
    CROSS JOIN jsonb_array_elements(CASE WHEN jsonb_typeof(editor_groups) = 'array' THEN editor_groups ELSE '[]' END) AS item (content)
    WHERE frame.slot <> tile.slot AND item.content -> 'tiles' ? frame.slot
    ORDER BY tileset.id, tile.slot, frame.slot LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'tileset % "%", group "%": its tile % is also a frame of the animated tile %. Remove one of them.',
            shared.id, shared.name, shared.group_name, shared.frame_slot, shared.slot;
    END IF;
END $$;

/* The settings of all tiles without their frames. */
CREATE FUNCTION pg_temp.without_frames(settings jsonb) RETURNS jsonb LANGUAGE sql AS $$
    SELECT COALESCE(jsonb_object_agg(key, CASE WHEN jsonb_typeof(value) = 'object' THEN value - 'animationFrames' ELSE value END), '{}')
    FROM jsonb_each(settings)
$$;

-- updated_at stays, because it decides the order of the tilesets.
UPDATE tileset
SET tile_map = (SELECT jsonb_object_agg(key, CASE WHEN jsonb_typeof(value) = 'object' THEN value - 'frameCount' ELSE value END) FROM jsonb_each(tile_map))
WHERE jsonb_typeof(tile_map) = 'object' AND jsonb_path_exists(tile_map, '$.*.frameCount');

UPDATE tileset
SET editor_groups = (
    SELECT jsonb_agg(CASE WHEN jsonb_typeof(content -> 'metadata') = 'object'
        THEN jsonb_set(content, '{metadata}', (content -> 'metadata')
            || CASE WHEN jsonb_typeof(content #> '{metadata,tileOverrides}') = 'object'
                THEN jsonb_build_object('tileOverrides', pg_temp.without_frames(content #> '{metadata,tileOverrides}')) ELSE '{}' END
            || CASE WHEN jsonb_typeof(content #> '{metadata,unresolvedTileOverrides}') = 'object'
                THEN jsonb_build_object('unresolvedTileOverrides', pg_temp.without_frames(content #> '{metadata,unresolvedTileOverrides}')) ELSE '{}' END)
        ELSE content END ORDER BY position)
    FROM jsonb_array_elements(editor_groups) WITH ORDINALITY AS item (content, position))
WHERE jsonb_typeof(editor_groups) = 'array'
  AND jsonb_path_exists(editor_groups, '$[*].metadata.*.*.animationFrames');

DROP FUNCTION pg_temp.without_frames(jsonb);
