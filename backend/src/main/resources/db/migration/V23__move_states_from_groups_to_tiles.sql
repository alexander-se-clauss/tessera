-- States were stored for a whole group and never reached the placed objects. They now belong to one tile of the group:
-- the one that the first state shows as sprite, else the first tile. States of a group without tiles are removed.
-- The settings of a tile are stored by its ID in "tileOverrides". A tile without a position has the ID of its slot.
UPDATE tileset
SET editor_groups = (
    SELECT jsonb_agg(
        CASE WHEN states.content = '{}'::jsonb THEN item.content
        ELSE jsonb_set(
            item.content,
            '{metadata}',
            (item.content -> 'metadata') - ARRAY['isStateful', 'stateDefs', 'stateTransitions']
            || CASE WHEN target.tile_id IS NULL THEN '{}'::jsonb
               ELSE jsonb_build_object('tileOverrides', settings.content
                   || jsonb_build_object(target.tile_id, COALESCE(settings.content -> target.tile_id, '{}'::jsonb) || states.content))
               END)
        END ORDER BY item.position)
    FROM jsonb_array_elements(tileset.editor_groups) WITH ORDINALITY AS item (content, position)
    CROSS JOIN LATERAL (
        SELECT COALESCE(jsonb_object_agg(entry.key, entry.value), '{}'::jsonb) AS content
        FROM jsonb_each(CASE WHEN jsonb_typeof(item.content -> 'metadata') = 'object' THEN item.content -> 'metadata' ELSE '{}' END) AS entry
        WHERE entry.key IN ('isStateful', 'stateDefs', 'stateTransitions')
    ) AS states
    CROSS JOIN LATERAL (
        SELECT CASE WHEN jsonb_typeof(item.content #> '{metadata,tileOverrides}') = 'object'
            THEN item.content #> '{metadata,tileOverrides}' ELSE '{}'::jsonb END AS content
    ) AS settings
    LEFT JOIN LATERAL (
        SELECT COALESCE(item.content -> 'tileRefs' -> (ref_slot.position::int - 1) ->> 'tileId', (slot.tile_index + 1)::text) AS tile_id
        FROM (
            SELECT value, position,
                   split_part(value, ',', 2)::int * GREATEST(tileset.columns, 1) + split_part(value, ',', 1)::int AS tile_index
            FROM jsonb_array_elements_text(
                CASE WHEN jsonb_typeof(item.content -> 'tiles') = 'array' THEN item.content -> 'tiles' ELSE '[]' END
            ) WITH ORDINALITY AS tile (value, position)
            WHERE value ~ '^\d+,\d+$'
        ) AS slot
        LEFT JOIN LATERAL jsonb_array_elements_text(
            CASE WHEN jsonb_typeof(item.content -> 'tileRefSlots') = 'array' THEN item.content -> 'tileRefSlots' ELSE item.content -> 'tiles' END
        ) WITH ORDINALITY AS ref_slot (value, position) ON ref_slot.value = slot.value
        ORDER BY (slot.tile_index::text = states.content #>> '{stateDefs,0,sprite,tileIndex}') IS TRUE DESC, slot.position
        LIMIT 1
    ) AS target ON TRUE
)
WHERE jsonb_typeof(editor_groups) = 'array'
  AND editor_groups <> '[]'::jsonb;
