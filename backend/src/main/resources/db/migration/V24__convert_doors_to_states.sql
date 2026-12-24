-- Placed doors (interaction "door") had their own settings: sprites, a key or a signal, and "open" or "closed".
-- They become objects with the states "Closed" and "Open", which are defined for their tile.
CREATE TEMP TABLE old_door ON COMMIT DROP AS
SELECT tile.tileset_id,
       tile.tile_index,
       jsonb_build_object(
           'isStateful', true,
           'stateDefs', jsonb_build_array(
               jsonb_build_object('id', 'closed', 'name', 'Closed', 'collision', 'solid',
                                  'sprite', jsonb_build_object('tileIndex', COALESCE(sprite.closed, tile.tile_index), 'x', 0, 'y', 0)),
               jsonb_build_object('id', 'open', 'name', 'Open', 'collision', 'passable',
                                  'sprite', jsonb_build_object('tileIndex', COALESCE(sprite.open, sprite.closed, tile.tile_index), 'x', 0, 'y', 0))
                   || CASE WHEN sprite.open IS NULL THEN '{"absent": true}'::jsonb ELSE '{}'::jsonb END),
           'stateTransitions',
               CASE WHEN door.props #>> '{trigger,type}' = 'signal' THEN '[]'::jsonb
                    ELSE jsonb_build_array(jsonb_build_object(
                        'id', 'use-item', 'fromStateId', 'closed', 'toStateId', 'open', 'condition', 'on_interact',
                        'requirement', jsonb_build_object(
                            'item', COALESCE(NULLIF(door.props #>> '{trigger,requiredItem}', ''), 'small_key'),
                            'consume', (door.props #> '{trigger,consume}') IS DISTINCT FROM 'false'::jsonb)))
               END
               || CASE WHEN door.props #>> '{trigger,type}' = 'signal' OR door.props #>> '{listener,action}' = 'toggle'
                    THEN '[{"id": "open", "fromStateId": "closed", "toStateId": "open", "condition": "on_trigger"}]'::jsonb
                    ELSE '[]'::jsonb END
               || CASE WHEN door.props #>> '{listener,action}' = 'toggle'
                    THEN '[{"id": "close", "fromStateId": "open", "toStateId": "closed", "condition": "on_trigger"}]'::jsonb
                    ELSE '[]'::jsonb END
       ) AS definition
FROM game_map
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(game_map.objects) = 'array' THEN game_map.objects ELSE '[]' END) AS item (content)
CROSS JOIN LATERAL (SELECT item.content -> 'properties' AS props) AS door
JOIN object_type ON object_type.id::text = item.content ->> 'objectTypeId'
CROSS JOIN LATERAL (
    SELECT object_type.tileset_id, (object_type.config #>> '{visual,tileIndex}')::int AS tile_index
) AS tile
CROSS JOIN LATERAL (
    SELECT CASE WHEN jsonb_typeof(door.props #> '{states,closed,sprite,tileIndex}') = 'number'
               THEN (door.props #>> '{states,closed,sprite,tileIndex}')::int END AS closed,
           CASE WHEN jsonb_typeof(door.props #> '{states,open,sprite,tileIndex}') = 'number'
               THEN (door.props #>> '{states,open,sprite,tileIndex}')::int END AS open
) AS saved
-- The editor saved the tile itself as open sprite, and the preview did not draw open doors. So this means "no open sprite".
CROSS JOIN LATERAL (
    SELECT saved.closed, CASE WHEN saved.open NOT IN (tile.tile_index, COALESCE(saved.closed, tile.tile_index)) THEN saved.open END AS open
) AS sprite
WHERE door.props #>> '{interaction,type}' = 'door'
  AND tile.tile_index IS NOT NULL;

-- Doors that share a tile get the most frequent settings.
CREATE TEMP TABLE door_tile ON COMMIT DROP AS
SELECT DISTINCT ON (tileset_id, tile_index) tileset_id, tile_index, definition, false AS is_converted, false AS has_states
FROM (SELECT tileset_id, tile_index, definition, count(*) AS doors FROM old_door GROUP BY tileset_id, tile_index, definition) AS variant
ORDER BY tileset_id, tile_index, doors DESC, definition::text;

DO $$
DECLARE
    door RECORD;
    sheet RECORD;
    tile_match RECORD;
    sheet_groups JSONB;
    group_position INT;
    tile_group JSONB;
    slot TEXT;
    tile_id TEXT;
    settings JSONB;
BEGIN
    FOR door IN SELECT * FROM door_tile LOOP
        SELECT id, GREATEST(columns, 1) AS columns, tile_map, editor_groups INTO sheet FROM tileset WHERE id = door.tileset_id;
        sheet_groups := CASE WHEN jsonb_typeof(sheet.editor_groups) = 'array' THEN sheet.editor_groups ELSE '[]'::jsonb END;
        slot := (door.tile_index % sheet.columns) || ',' || (door.tile_index / sheet.columns);

        SELECT item.position - 1 AS position, item.content INTO tile_match
        FROM jsonb_array_elements(sheet_groups) WITH ORDINALITY AS item (content, position)
        WHERE item.content -> 'tiles' @> to_jsonb(slot)
        ORDER BY item.position LIMIT 1;

        IF FOUND THEN
            group_position := tile_match.position;
            tile_group := tile_match.content;
        ELSE
            -- Only tiles in a group can have settings.
            CONTINUE WHEN sheet.tile_map -> slot IS NULL;
            group_position := jsonb_array_length(sheet_groups);
            tile_group := jsonb_build_object(
                'id', gen_random_uuid()::text, 'name', 'Doors', 'type', 'object', 'orderIndex', group_position,
                'tiles', jsonb_build_array(slot),
                'tileRefs', jsonb_build_array(jsonb_build_object('tileId', door.tile_index + 1, 'x', 0, 'y', 0)),
                'metadata', '{"width": 1, "height": 1, "tileType": "object", "solid": true, "defaultCollision": "solid"}'::jsonb);
            sheet_groups := sheet_groups || jsonb_build_array(tile_group);
        END IF;

        -- A tile without a position has the ID of its slot.
        SELECT tile_group -> 'tileRefs' -> (ref_slot.position::int - 1) ->> 'tileId' INTO tile_id
        FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(tile_group -> 'tileRefSlots') = 'array'
            THEN tile_group -> 'tileRefSlots' ELSE tile_group -> 'tiles' END) WITH ORDINALITY AS ref_slot (value, position)
        WHERE ref_slot.value = slot LIMIT 1;
        tile_id := COALESCE(tile_id, (door.tile_index + 1)::text);
        settings := COALESCE(tile_group #> ARRAY['metadata', 'tileOverrides', tile_id], '{}'::jsonb);

        -- A tile with states keeps them. The preview has used them for its doors already.
        IF settings -> 'isStateful' = 'true'::jsonb AND COALESCE(settings -> 'stateDefs', '[]'::jsonb) <> '[]'::jsonb THEN
            UPDATE door_tile SET has_states = true WHERE tileset_id = door.tileset_id AND tile_index = door.tile_index;
            CONTINUE;
        END IF;

        tile_group := tile_group || jsonb_build_object('metadata',
            COALESCE(tile_group -> 'metadata', '{}'::jsonb) || jsonb_build_object('tileOverrides',
                COALESCE(tile_group #> '{metadata,tileOverrides}', '{}'::jsonb)
                    || jsonb_build_object(tile_id, settings || door.definition)));
        UPDATE tileset SET editor_groups = jsonb_set(sheet_groups, ARRAY[group_position::text], tile_group) WHERE id = sheet.id;
        UPDATE door_tile SET is_converted = true WHERE tileset_id = door.tileset_id AND tile_index = door.tile_index;
    END LOOP;
END $$;

-- Remove the settings of the old doors from all objects. The new version rejects changes that are based on the old objects.
UPDATE game_map
SET version = version + 1,
    objects = (
        SELECT jsonb_agg(CASE WHEN jsonb_typeof(old.props) IS DISTINCT FROM 'object' THEN item.content
            ELSE jsonb_set(item.content, '{properties}',
                clean.props || CASE
                    WHEN old.props #>> '{interaction,type}' IS DISTINCT FROM 'door' THEN '{}'::jsonb
                    WHEN tile.is_converted THEN
                        jsonb_build_object('interaction', NULL, 'currentState', old.state, 'initialStateId', old.state)
                        || CASE
                            WHEN jsonb_typeof(clean.props -> 'listener') = 'object' THEN jsonb_build_object('listener',
                                (clean.props -> 'listener') - 'targetStateId' || CASE old.props #>> '{listener,action}'
                                    WHEN 'open' THEN '{"targetStateId": "open"}'::jsonb
                                    WHEN 'close' THEN '{"targetStateId": "closed"}'::jsonb
                                    ELSE '{}'::jsonb END)
                            WHEN old.props #>> '{trigger,type}' = 'signal' AND old.props #>> '{trigger,signalId}' <> ''
                                THEN jsonb_build_object('listener', jsonb_build_object('triggerId', old.props #> '{trigger,signalId}'))
                            ELSE '{}'::jsonb END
                        || CASE
                            WHEN jsonb_typeof(old.props -> 'emitter') = 'object' OR COALESCE(old.props ->> 'firesTriggerId', '') = '' THEN '{}'::jsonb
                            ELSE jsonb_build_object('emitter', jsonb_build_object(
                                'triggerId', old.props -> 'firesTriggerId', 'condition', 'on_state_change')) END
                    WHEN tile.has_states THEN '{"interaction": null}'::jsonb
                    -- The tile has no group, so it cannot have states. The object keeps its collision.
                    ELSE jsonb_build_object('interaction', NULL, 'solidOverride', old.state = 'closed') END)
            END ORDER BY item.position)
        FROM jsonb_array_elements(game_map.objects) WITH ORDINALITY AS item (content, position)
        CROSS JOIN LATERAL (
            SELECT item.content -> 'properties' AS props,
                   CASE WHEN item.content #>> '{properties,currentState}' = 'open' THEN 'open' ELSE 'closed' END AS state
        ) AS old
        CROSS JOIN LATERAL (
            SELECT CASE WHEN jsonb_typeof(old.props) = 'object'
                THEN (old.props - ARRAY['states', 'initialState', 'trigger', 'persistence']) #- '{listener,action}' END AS props
        ) AS clean
        LEFT JOIN LATERAL (
            SELECT door_tile.is_converted, door_tile.has_states
            FROM object_type
            JOIN door_tile ON door_tile.tileset_id = object_type.tileset_id
                AND door_tile.tile_index = (object_type.config #>> '{visual,tileIndex}')::int
            WHERE object_type.id::text = item.content ->> 'objectTypeId'
        ) AS tile ON TRUE
    )
WHERE jsonb_typeof(objects) = 'array'
  AND EXISTS (
    SELECT 1 FROM jsonb_array_elements(objects) AS item (content)
    WHERE item.content #>> '{properties,interaction,type}' = 'door'
       OR item.content #> '{properties,states}' IS NOT NULL
       OR item.content #> '{properties,initialState}' IS NOT NULL
       OR item.content #> '{properties,trigger}' IS NOT NULL
       OR item.content #> '{properties,persistence}' IS NOT NULL
       OR item.content #> '{properties,listener,action}' IS NOT NULL
  );
