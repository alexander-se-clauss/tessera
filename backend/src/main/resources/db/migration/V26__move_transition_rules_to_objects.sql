-- What starts a transition, and which item it needs, was stored for the tile. It now belongs to each placed object
-- ("transitionRules" in its properties, by transition ID). The tile keeps only from which state to which it leads.
CREATE TEMP TABLE tile_rules ON COMMIT DROP AS
SELECT DISTINCT ON (slot.tileset_id, slot.tile_index) slot.tileset_id, slot.tile_index, rules.content
FROM (
    -- The settings of a tile are stored by its ID. A tile without a position has the ID of its slot.
    SELECT tileset.id AS tileset_id, item.position AS group_position, tile.tile_index,
           item.content #> ARRAY['metadata', 'tileOverrides',
               COALESCE(item.content -> 'tileRefs' -> (ref_slot.position::int - 1) ->> 'tileId', (tile.tile_index + 1)::text)] AS settings
    FROM tileset
    CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(tileset.editor_groups) = 'array' THEN tileset.editor_groups ELSE '[]' END)
        WITH ORDINALITY AS item (content, position)
    CROSS JOIN LATERAL jsonb_array_elements_text(CASE WHEN jsonb_typeof(item.content -> 'tiles') = 'array' THEN item.content -> 'tiles' ELSE '[]' END)
        AS group_tile (slot)
    CROSS JOIN LATERAL (
        SELECT CASE WHEN group_tile.slot ~ '^\d+,\d+$' THEN
            split_part(group_tile.slot, ',', 2)::int * GREATEST(tileset.columns, 1) + split_part(group_tile.slot, ',', 1)::int END AS tile_index
    ) AS tile
    LEFT JOIN LATERAL jsonb_array_elements_text(
        CASE WHEN jsonb_typeof(item.content -> 'tileRefSlots') = 'array' THEN item.content -> 'tileRefSlots' ELSE item.content -> 'tiles' END
    ) WITH ORDINALITY AS ref_slot (value, position) ON ref_slot.value = group_tile.slot
    WHERE tile.tile_index IS NOT NULL
) AS slot
CROSS JOIN LATERAL (
    SELECT COALESCE(jsonb_object_agg(transition ->> 'id', jsonb_strip_nulls(jsonb_build_object(
               'condition', transition -> 'condition', 'requirement', transition -> 'requirement')))
           FILTER (WHERE transition ->> 'id' IS NOT NULL AND transition ->> 'condition' IS NOT NULL), '{}'::jsonb) AS content
    FROM jsonb_array_elements(CASE WHEN jsonb_typeof(slot.settings -> 'stateTransitions') = 'array'
        THEN slot.settings -> 'stateTransitions' ELSE '[]' END) AS list (transition)
) AS rules
-- The preview uses the first group in which the tile has states.
WHERE slot.settings -> 'isStateful' = 'true'::jsonb
  AND jsonb_typeof(slot.settings -> 'stateDefs') = 'array'
  AND slot.settings -> 'stateDefs' <> '[]'::jsonb
ORDER BY slot.tileset_id, slot.tile_index, slot.group_position;

-- The new version rejects changes that are based on the old objects.
UPDATE game_map
SET version = version + 1,
    objects = (
        SELECT jsonb_agg(CASE WHEN rules.content IS NULL THEN item.content
            ELSE jsonb_set(item.content, '{properties}',
                CASE WHEN jsonb_typeof(item.content -> 'properties') = 'object' THEN item.content -> 'properties' ELSE '{}' END
                    || jsonb_build_object('transitionRules', rules.content))
            END ORDER BY item.position)
        FROM jsonb_array_elements(game_map.objects) WITH ORDINALITY AS item (content, position)
        LEFT JOIN LATERAL (
            SELECT tile_rules.content
            FROM object_type
            JOIN tile_rules ON tile_rules.tileset_id = object_type.tileset_id
                AND tile_rules.tile_index::text = object_type.config #>> '{visual,tileIndex}'
            WHERE object_type.id::text = item.content ->> 'objectTypeId' AND tile_rules.content <> '{}'::jsonb
        ) AS rules ON TRUE
    )
WHERE jsonb_typeof(objects) = 'array'
  AND EXISTS (
    SELECT 1
    FROM jsonb_array_elements(objects) AS item (content)
    JOIN object_type ON object_type.id::text = item.content ->> 'objectTypeId'
    JOIN tile_rules ON tile_rules.tileset_id = object_type.tileset_id
        AND tile_rules.tile_index::text = object_type.config #>> '{visual,tileIndex}'
    WHERE tile_rules.content <> '{}'::jsonb
  );

UPDATE tileset
SET editor_groups = (
    SELECT jsonb_agg(CASE WHEN jsonb_typeof(item.content #> '{metadata,tileOverrides}') IS DISTINCT FROM 'object' THEN item.content
        ELSE jsonb_set(item.content, '{metadata,tileOverrides}', (
            SELECT COALESCE(jsonb_object_agg(tile.id, CASE WHEN jsonb_typeof(tile.settings -> 'stateTransitions') IS DISTINCT FROM 'array' THEN tile.settings
                ELSE jsonb_set(tile.settings, '{stateTransitions}', (
                    SELECT COALESCE(jsonb_agg(CASE WHEN jsonb_typeof(list.transition) = 'object'
                        THEN list.transition - ARRAY['condition', 'requirement'] ELSE list.transition END ORDER BY list.position), '[]'::jsonb)
                    FROM jsonb_array_elements(tile.settings -> 'stateTransitions') WITH ORDINALITY AS list (transition, position)))
                END), '{}'::jsonb)
            FROM jsonb_each(item.content #> '{metadata,tileOverrides}') AS tile (id, settings)))
        END ORDER BY item.position)
    FROM jsonb_array_elements(tileset.editor_groups) WITH ORDINALITY AS item (content, position)
)
WHERE jsonb_typeof(editor_groups) = 'array'
  AND editor_groups @? '$[*].metadata.tileOverrides.*.stateTransitions[*].condition';
