-- Removes what only earlier versions of the editor have written: the object type of an event, the states of an object type,
-- and maps without an object layer. Whatever would be lost stops the migration, and nothing is changed.
DO $$
DECLARE
    problems text;
BEGIN
    SELECT string_agg(problem, E'\n' ORDER BY problem) INTO problems
    FROM (
        SELECT format('map_event %s "%s" on map %s: it has the object type %s. Place an object instead.', id, name, map_id, object_type_id) AS problem
        FROM map_event WHERE object_type_id IS NOT NULL
        UNION ALL
        -- The editor and the game use only the states of the tile. Those of the type are fine to remove if they are a copy.
        SELECT format('object_type %s "%s": its states are not defined for a tile of its tileset.', object_type.id, object_type.name)
        FROM object_type JOIN tileset ON tileset.id = object_type.tileset_id
        WHERE jsonb_path_exists(object_type.config, '$.stateDefs[*] ? (@ != null)')
          AND NOT EXISTS (
            SELECT FROM jsonb_path_query(tileset.editor_groups, '$[*].metadata.tileOverrides.*.stateDefs[*].id') AS tile_state (id)
            WHERE tile_state.id IN (SELECT jsonb_path_query(object_type.config, '$.stateDefs[*].id')))
    ) AS found;
    IF problems IS NOT NULL THEN RAISE EXCEPTION E'Some data cannot be converted without a loss:\n%', problems; END IF;
END $$;

ALTER TABLE map_event DROP COLUMN object_type_id;

UPDATE object_type SET config = config - ARRAY['isStateful', 'stateDefs', 'stateTransitions']
WHERE config ?| ARRAY['isStateful', 'stateDefs', 'stateTransitions'];

-- The same layer that saving such a map has added until now. The new version rejects changes that are based on the old layers.
UPDATE game_map
SET version = version + 1,
    layers = (
        SELECT jsonb_agg(layer.content ORDER BY (layer.content ->> 'order')::int, layer.position)
        FROM (
            SELECT content, position FROM jsonb_array_elements(game_map.layers) WITH ORDINALITY AS stored (content, position)
            UNION ALL
            SELECT jsonb_build_object('id', (SELECT COALESCE(max((content ->> 'id')::bigint), 0) + 1 FROM jsonb_array_elements(game_map.layers) AS content),
                'name', 'Objects', 'type', 'object', 'visible', true, 'locked', false, 'order', 1, 'tiles', '[]'::jsonb), jsonb_array_length(game_map.layers) + 1
        ) AS layer)
WHERE jsonb_typeof(layers) = 'array' AND layers <> '[]' AND NOT jsonb_path_exists(layers, '$[*] ? (@.type == "object")');
