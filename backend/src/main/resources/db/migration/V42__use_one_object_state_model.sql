-- Placed objects get one representation for each setting: "transitionRule", "initialStateId", "emitter", "listener" and,
-- for tiles, an explicit "destructible". Whatever has no exact equivalent stops the migration, and nothing is changed.

-- The visual states of object types have no equivalent. The states of a tile replaced them.
DO $$
DECLARE
    old_type RECORD;
BEGIN
    SELECT id INTO old_type FROM object_type
    WHERE COALESCE(config -> 'states', 'null') NOT IN ('null', '[]') OR COALESCE(config ->> 'defaultState', '') <> ''
    ORDER BY id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'object_type %: its visual states (states, defaultState) cannot be converted. Define the states for its tile instead.', old_type.id;
    END IF;
END $$;

UPDATE object_type SET config = config - ARRAY['states', 'defaultState'] WHERE config ?| ARRAY['states', 'defaultState'];

-- A tile without the setting was destructible if a contact tag damages it. A destructible tile needs a stored outcome.
UPDATE tileset
SET editor_groups = (
    SELECT jsonb_agg(CASE WHEN jsonb_typeof(item.content #> '{metadata,tileOverrides}') IS DISTINCT FROM 'object' THEN item.content
        ELSE jsonb_set(item.content, '{metadata,tileOverrides}', (
            SELECT COALESCE(jsonb_object_agg(tile.id, CASE
                WHEN jsonb_typeof(tile.settings -> 'contactReactions') IS DISTINCT FROM 'object'
                    OR COALESCE(tile.settings #> '{contactReactions,destructible}', 'null') <> 'null' THEN tile.settings
                WHEN tile.settings @? '$.contactReactions.responses[*] ? (@.type == "damage")'
                    THEN jsonb_set(tile.settings, '{contactReactions}',
                        '{"defeatStateId": null}' || (tile.settings -> 'contactReactions') || '{"destructible": true}')
                ELSE jsonb_set(tile.settings, '{contactReactions,destructible}', 'false')
                END), '{}')
            FROM jsonb_each(item.content #> '{metadata,tileOverrides}') AS tile (id, settings)))
        END ORDER BY item.position)
    FROM jsonb_array_elements(tileset.editor_groups) WITH ORDINALITY AS item (content, position)
)
WHERE jsonb_typeof(editor_groups) = 'array'
  AND editor_groups @? '$[*].metadata.tileOverrides.*.contactReactions ? (!exists(@.destructible) || @.destructible == null)';

-- The settings of a tile are stored by its ID. A tile without a position has the ID of its slot.
CREATE TEMP TABLE tile_in_group ON COMMIT DROP AS
SELECT tileset.id AS tileset_id, item.position AS group_position, tile.tile_index, saved.settings,
       COALESCE(saved.settings #> '{contactReactions,responses,0}', 'null') <> 'null' AS has_responses,
       COALESCE(saved.settings #> '{contactReactions,destructible}' = 'true', false) AS is_destructible
FROM tileset
CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(tileset.editor_groups) = 'array' THEN tileset.editor_groups ELSE '[]' END)
    WITH ORDINALITY AS item (content, position)
CROSS JOIN LATERAL (
    SELECT DISTINCT value AS slot
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(item.content -> 'tiles') = 'array' THEN item.content -> 'tiles' ELSE '[]' END)
    WHERE value ~ '^\d+,\d+$'
) AS group_tile
CROSS JOIN LATERAL (
    SELECT split_part(group_tile.slot, ',', 2)::int * GREATEST(tileset.columns, 1) + split_part(group_tile.slot, ',', 1)::int AS tile_index
) AS tile
LEFT JOIN LATERAL (
    SELECT min(position) AS position
    FROM jsonb_array_elements_text(CASE WHEN jsonb_typeof(item.content -> 'tileRefSlots') = 'array'
        THEN item.content -> 'tileRefSlots' ELSE item.content -> 'tiles' END) WITH ORDINALITY AS list (value, position)
    WHERE value = group_tile.slot
) AS ref_slot ON TRUE
CROSS JOIN LATERAL (
    SELECT item.content #> ARRAY['metadata', 'tileOverrides',
        COALESCE(item.content -> 'tileRefs' -> (ref_slot.position::int - 1) ->> 'tileId', (tile.tile_index + 1)::text)] AS settings
) AS saved
WHERE jsonb_typeof(saved.settings) = 'object';

-- What the game uses for the objects of a type: the first group with states, and the first one with reactions.
CREATE TEMP TABLE type_tile ON COMMIT DROP AS
SELECT object_type.id::text AS type_id,
       active.settings -> 'stateDefs' AS states,
       -- Transitions are kept while the states of a tile are off.
       ARRAY(
           SELECT transition ->> 'id'
           FROM jsonb_array_elements(CASE
               WHEN jsonb_typeof(COALESCE(active.settings, inactive.settings) -> 'stateTransitions') = 'array'
               THEN COALESCE(active.settings, inactive.settings) -> 'stateTransitions' ELSE '[]' END) WITH ORDINALITY AS list (transition, position)
           WHERE transition ->> 'id' IS NOT NULL ORDER BY position) AS transitions,
       COALESCE(reactions.is_destructible, false) AS is_destructible
FROM object_type
LEFT JOIN LATERAL (
    SELECT settings FROM tile_in_group AS tile
    WHERE tile.tileset_id = object_type.tileset_id AND tile.tile_index::text = object_type.config #>> '{visual,tileIndex}'
      AND settings -> 'isStateful' = 'true' AND jsonb_typeof(settings -> 'stateDefs') = 'array' AND settings -> 'stateDefs' <> '[]'
    ORDER BY group_position LIMIT 1
) AS active ON TRUE
LEFT JOIN LATERAL (
    SELECT settings FROM tile_in_group AS tile
    WHERE tile.tileset_id = object_type.tileset_id AND tile.tile_index::text = object_type.config #>> '{visual,tileIndex}'
      AND jsonb_typeof(settings -> 'stateTransitions') = 'array' AND settings -> 'stateTransitions' <> '[]'
    ORDER BY group_position LIMIT 1
) AS inactive ON TRUE
LEFT JOIN LATERAL (
    SELECT is_destructible FROM tile_in_group AS tile
    WHERE tile.tileset_id = object_type.tileset_id AND tile.tile_index::text = object_type.config #>> '{visual,tileIndex}'
      AND (has_responses OR is_destructible)
    ORDER BY has_responses DESC, group_position LIMIT 1
) AS reactions ON TRUE;

/* The ID of a state that is given by its ID or its name. An unknown one stays as it is, like that of a deleted state. */
CREATE FUNCTION pg_temp.state_id(states jsonb, state text) RETURNS text LANGUAGE sql AS $$
    SELECT COALESCE(
        (SELECT found ->> 'id' FROM jsonb_array_elements(COALESCE(states, '[]')) WITH ORDINALITY AS list (found, position)
         WHERE state IN (found ->> 'id', found ->> 'name') ORDER BY (found ->> 'id' = state) DESC, position LIMIT 1),
        state)
$$;

/* Merges the changes of a phase. Null removes a property. */
CREATE FUNCTION pg_temp.with_changes(properties jsonb, changes jsonb) RETURNS jsonb LANGUAGE sql AS $$
    SELECT (properties || changes) - ARRAY(SELECT key FROM jsonb_each(changes) WHERE value = 'null')
$$;

/* The properties of an object in the current form. "place" names the object if that is not possible. */
CREATE FUNCTION pg_temp.current_properties(old jsonb, object_type_id text, place text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    result jsonb := old - ARRAY['transitionRules', 'currentState', 'firesTriggerId', 'respondsToTriggerId'];
    rules jsonb := COALESCE(old -> 'transitionRules', 'null');
    current_state text := NULLIF(old ->> 'currentState', '');
    initial_state text := NULLIF(old ->> 'initialStateId', '');
    sent text := NULLIF(old ->> 'firesTriggerId', '');
    received text := NULLIF(old ->> 'respondsToTriggerId', '');
    interaction text := old #>> '{interaction,type}';
    is_pushable boolean := COALESCE(old #>> '{movement,pattern}' IN ('push_once', 'push_infinite'), false);
    tile RECORD;
    is_known boolean;
    covered int;
    variants int;
BEGIN
    SELECT * INTO tile FROM type_tile WHERE type_id = object_type_id;
    is_known := FOUND;

    -- A single rule already goes before the older ones. Rules of transitions that the tile does not have can never apply.
    IF rules NOT IN ('null', '{}') AND COALESCE(old -> 'transitionRule', 'null') = 'null' THEN
        IF NOT is_known THEN RAISE EXCEPTION '%: the object type of its transitionRules is missing', place; END IF;
        SELECT count(*), count(DISTINCT jsonb_build_array(rule -> 'condition', rule #> '{requirement,item}',
                   COALESCE(rule #>> '{requirement,itemId}', ''), COALESCE(rule #> '{requirement,consume}' = 'true', false)))
        INTO covered, variants
        FROM unnest(tile.transitions) AS transition (id) CROSS JOIN LATERAL (SELECT rules -> transition.id AS rule) AS saved
        WHERE jsonb_typeof(rule) = 'object';
        IF covered > 0 THEN
            IF covered < cardinality(tile.transitions) THEN
                RAISE EXCEPTION '%: transitionRules has no rule for some transitions of the tile', place;
            END IF;
            IF variants > 1 THEN RAISE EXCEPTION '%: transitionRules has different rules', place; END IF;
            result := result || jsonb_build_object('transitionRule', rules -> tile.transitions[1]);
        END IF;
    END IF;

    current_state := pg_temp.state_id(tile.states, current_state);
    IF initial_state IS NULL THEN
        initial_state := current_state;
    ELSE
        initial_state := pg_temp.state_id(tile.states, initial_state);
        IF current_state <> initial_state THEN RAISE EXCEPTION '%: currentState and initialStateId differ', place; END IF;
    END IF;
    IF initial_state IS NOT NULL THEN result := result || jsonb_build_object('initialStateId', initial_state); END IF;
    IF pg_temp.state_id(tile.states, old #>> '{listener,targetStateId}') <> old #>> '{listener,targetStateId}' THEN
        RAISE EXCEPTION '%: its listener has the name of a state instead of the ID', place;
    END IF;

    -- Without a target, it only takes the action key and does nothing. That is the same as an empty text.
    IF interaction = 'toggle_state' THEN
        IF COALESCE(old #>> '{interaction,targetState}', '') <> '' THEN
            RAISE EXCEPTION '%: the interaction toggle_state with a target state cannot be converted', place;
        END IF;
        IF COALESCE(old ->> 'dialogue', '') <> '' THEN
            RAISE EXCEPTION '%: the interaction toggle_state of an object with a text cannot be converted', place;
        END IF;
        result := jsonb_set(result, '{interaction}', (old -> 'interaction') - 'targetState' || '{"type": "talk"}');
    END IF;

    -- It was sent when the object was pushed or gave its loot. An emitter has one of these conditions.
    IF sent IS NOT NULL THEN
        IF COALESCE(old -> 'emitter', 'null') <> 'null' THEN RAISE EXCEPTION '%: it has firesTriggerId and an emitter', place; END IF;
        IF is_pushable = COALESCE(interaction = 'collect', false) THEN
            RAISE EXCEPTION '%: firesTriggerId has no single condition for an emitter', place;
        END IF;
        IF NOT is_pushable AND COALESCE(old #>> '{interaction,triggerId}', '') <> '' THEN
            RAISE EXCEPTION '%: firesTriggerId and the trigger of its interaction conflict', place;
        END IF;
        result := result || jsonb_build_object('emitter', jsonb_build_object(
            'triggerId', sent, 'condition', CASE WHEN is_pushable THEN 'on_pushed' ELSE 'on_collected' END));
    END IF;

    -- It made the object visible and passable, like a listener of an object without states.
    IF received IS NOT NULL THEN
        IF COALESCE(old -> 'listener', 'null') <> 'null' THEN RAISE EXCEPTION '%: it has respondsToTriggerId and a listener', place; END IF;
        IF NOT is_known OR tile.states IS NOT NULL THEN
            RAISE EXCEPTION '%: respondsToTriggerId of an object with states or without a type cannot be converted', place;
        END IF;
        result := result || jsonb_build_object('listener', jsonb_build_object('triggerId', received));
    END IF;

    -- Such an object follows its tile or its "resetOverride".
    IF tile.is_destructible THEN result := result - 'resetBehavior'; END IF;
    RETURN result;
END $$;

DO $$
DECLARE
    old_keys CONSTANT text[] := ARRAY['transitionRules', 'currentState', 'firesTriggerId', 'respondsToTriggerId'];
    converted_keys CONSTANT text[] := ARRAY['transitionRule', 'initialStateId', 'interaction', 'emitter', 'listener', 'resetBehavior'];
    map RECORD;
    entry RECORD;
    phase RECORD;
    new_objects jsonb;
    new_phases jsonb;
    -- The objects as they are in the phase that was handled last, by ID: "type", "old" and "new" properties.
    resolved jsonb;
    object jsonb;
    inherited jsonb;
    fields jsonb;
    changes jsonb;
    old_properties jsonb;
    new_properties jsonb;
    next_list jsonb;
    place text;
    type_id text;
    key text;
BEGIN
    FOR map IN
        SELECT game_map.id, game_map.objects, game_map.phases, project.story
        FROM game_map JOIN project ON project.id = game_map.project_id ORDER BY game_map.id
    LOOP
        new_objects := '[]';
        new_phases := map.phases;
        resolved := '{}';

        FOR entry IN SELECT content FROM jsonb_array_elements(map.objects) WITH ORDINALITY AS list (content, position) ORDER BY position LOOP
            object := entry.content;
            old_properties := CASE WHEN jsonb_typeof(object -> 'properties') = 'object' THEN object -> 'properties' ELSE '{}' END;
            new_properties := pg_temp.current_properties(old_properties, object ->> 'objectTypeId',
                format('game_map %s, object %s', map.id, object ->> 'id'));
            IF new_properties <> old_properties THEN object := jsonb_set(object, '{properties}', new_properties); END IF;
            new_objects := new_objects || jsonb_build_array(object);
            resolved := resolved || jsonb_build_object(COALESCE(object ->> 'id', ''),
                jsonb_build_object('type', object -> 'objectTypeId', 'old', old_properties, 'new', new_properties));
        END LOOP;

        -- The phases build on each other in the order of the story.
        FOR phase IN
            SELECT list.position - 1 AS index, list.content -> 'phaseId' AS id, list.content -> 'objects' AS edits
            FROM jsonb_array_elements(map.phases) WITH ORDINALITY AS list (content, position)
            LEFT JOIN LATERAL (
                SELECT min(story_phase.position) AS position
                FROM jsonb_array_elements(CASE WHEN jsonb_typeof(map.story -> 'phases') = 'array' THEN map.story -> 'phases' ELSE '[]' END)
                    WITH ORDINALITY AS story_phase (content, position)
                WHERE story_phase.content -> 'id' = list.content -> 'phaseId'
            ) AS story_order ON TRUE
            WHERE jsonb_typeof(list.content -> 'objects') = 'object'
            ORDER BY story_order.position NULLS LAST, list.position
        LOOP
            resolved := resolved - ARRAY(SELECT jsonb_array_elements_text(
                CASE WHEN jsonb_typeof(phase.edits -> 'removed') = 'array' THEN phase.edits -> 'removed' ELSE '[]' END));

            IF jsonb_typeof(phase.edits -> 'changed') = 'array' THEN
                next_list := '[]';
                FOR entry IN SELECT content FROM jsonb_array_elements(phase.edits -> 'changed') WITH ORDINALITY AS list (content, position) ORDER BY position LOOP
                    object := entry.content;
                    fields := object -> 'fields';
                    changes := CASE WHEN jsonb_typeof(fields -> 'properties') = 'object' THEN fields -> 'properties' ELSE '{}' END;
                    inherited := resolved -> (object ->> 'id');
                    place := format('game_map %s, object %s in phase %s', map.id, object ->> 'id', phase.id #>> '{}');
                    IF inherited IS NULL THEN
                        IF changes ?| old_keys OR changes #>> '{interaction,type}' = 'toggle_state' THEN
                            RAISE EXCEPTION '%: it is changed, but earlier phases do not have it', place;
                        END IF;
                    ELSE
                        type_id := COALESCE(fields ->> 'objectTypeId', inherited ->> 'type');
                        old_properties := pg_temp.with_changes(inherited -> 'old', changes);
                        new_properties := pg_temp.current_properties(old_properties, type_id, place);
                        changes := changes - old_keys;
                        FOREACH key IN ARRAY converted_keys LOOP
                            CONTINUE WHEN NULLIF(new_properties -> key, 'null')
                                IS NOT DISTINCT FROM NULLIF(pg_temp.with_changes(inherited -> 'new', changes) -> key, 'null');
                            changes := changes - key;
                            IF NULLIF(new_properties -> key, 'null') IS DISTINCT FROM NULLIF(inherited -> 'new' -> key, 'null') THEN
                                changes := changes || jsonb_build_object(key, new_properties -> key);
                            END IF;
                        END LOOP;
                        resolved := resolved || jsonb_build_object(object ->> 'id', jsonb_build_object(
                            'type', type_id, 'old', old_properties, 'new', pg_temp.with_changes(inherited -> 'new', changes)));
                        IF changes IS DISTINCT FROM COALESCE(fields -> 'properties', '{}') THEN
                            fields := fields - 'properties' || CASE WHEN changes = '{}' THEN '{}' ELSE jsonb_build_object('properties', changes) END;
                            CONTINUE WHEN fields = '{}';
                            object := jsonb_set(object, '{fields}', fields);
                        END IF;
                    END IF;
                    next_list := next_list || jsonb_build_array(object);
                END LOOP;
                new_phases := jsonb_set(new_phases, ARRAY[phase.index::text, 'objects', 'changed'], next_list);
            END IF;

            IF jsonb_typeof(phase.edits -> 'added') = 'array' THEN
                next_list := '[]';
                FOR entry IN SELECT content FROM jsonb_array_elements(phase.edits -> 'added') WITH ORDINALITY AS list (content, position) ORDER BY position LOOP
                    object := entry.content;
                    old_properties := CASE WHEN jsonb_typeof(object -> 'properties') = 'object' THEN object -> 'properties' ELSE '{}' END;
                    new_properties := pg_temp.current_properties(old_properties, object ->> 'objectTypeId',
                        format('game_map %s, object %s in phase %s', map.id, object ->> 'id', phase.id #>> '{}'));
                    IF new_properties <> old_properties THEN object := jsonb_set(object, '{properties}', new_properties); END IF;
                    next_list := next_list || jsonb_build_array(object);
                    resolved := resolved || jsonb_build_object(COALESCE(object ->> 'id', ''),
                        jsonb_build_object('type', object -> 'objectTypeId', 'old', old_properties, 'new', new_properties));
                END LOOP;
                new_phases := jsonb_set(new_phases, ARRAY[phase.index::text, 'objects', 'added'], next_list);
            END IF;
        END LOOP;

        -- The new version rejects changes that are based on the old objects.
        IF new_objects <> map.objects OR new_phases <> map.phases THEN
            UPDATE game_map SET version = version + 1, objects = new_objects, phases = new_phases WHERE id = map.id;
        END IF;
    END LOOP;
END $$;

DROP FUNCTION pg_temp.current_properties(jsonb, text, text);
DROP FUNCTION pg_temp.with_changes(jsonb, jsonb);
DROP FUNCTION pg_temp.state_id(jsonb, text);
