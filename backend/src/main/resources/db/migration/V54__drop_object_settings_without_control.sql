-- Every stored setting of a placed object can be edited and has an effect. "visible" is only a value of the running game,
-- movements other than pushing never had an effect, and an object sends its trigger only from its emitter, or with the
-- interaction "trigger". Whatever has no exact equivalent stops the migration, and nothing is changed.

/* Merges the changes of a phase. Null removes a property. */
CREATE FUNCTION pg_temp.with_changes(properties jsonb, changes jsonb) RETURNS jsonb LANGUAGE sql AS $$
    SELECT (properties || changes) - ARRAY(SELECT key FROM jsonb_each(changes) WHERE value = 'null')
$$;

/* The properties of an object in the current form. "place" names the object if that is not possible. */
CREATE FUNCTION pg_temp.current_properties(old jsonb, place text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    result jsonb := old - 'visible';
    movement jsonb := old -> 'movement';
    interaction jsonb := old -> 'interaction';
    sent jsonb := COALESCE(old #> '{interaction,triggerId}', 'null');
    is_pushable boolean := COALESCE(old #>> '{movement,pattern}' IN ('push_once', 'push_infinite'), false);
BEGIN
    -- An object that spawns is hidden at the start anyway.
    IF old -> 'visible' = 'false' AND (old #> '{listener,spawns}' = 'true') IS NOT TRUE THEN
        RAISE EXCEPTION '%: it is hidden (visible), but does not spawn', place;
    END IF;

    IF jsonb_typeof(movement) = 'object' THEN
        IF NOT is_pushable THEN
            RAISE EXCEPTION '%: its movement "%" has no effect. Choose another one.', place, movement ->> 'pattern';
        END IF;
        IF jsonb_strip_nulls(movement) - 'pattern' <> '{}' THEN
            RAISE EXCEPTION '%: its movement has settings without an effect: %', place, jsonb_strip_nulls(movement) - 'pattern';
        END IF;
        result := jsonb_set(result, '{movement}', jsonb_strip_nulls(movement));
    END IF;

    -- The trigger of loot was sent when the object gave it or was pushed, and the one of a text only when the object was pushed.
    IF interaction ->> 'type' IN ('collect', 'talk') AND interaction ? 'triggerId' THEN
        IF sent NOT IN ('null', '""') THEN
            IF COALESCE(old -> 'emitter', 'null') <> 'null' THEN
                RAISE EXCEPTION '%: it has an emitter and the trigger % of its interaction', place, sent;
            END IF;
            IF jsonb_typeof(sent) <> 'string' OR is_pushable = (interaction ->> 'type' = 'collect') THEN
                RAISE EXCEPTION '%: the trigger % of its interaction has no single condition for an emitter', place, sent;
            END IF;
            result := result || jsonb_build_object('emitter', jsonb_build_object(
                'triggerId', sent, 'condition', CASE WHEN is_pushable THEN 'on_pushed' ELSE 'on_collected' END));
        END IF;
        result := jsonb_set(result, '{interaction}', interaction - 'triggerId');
    END IF;
    RETURN result;
END $$;

DO $$
DECLARE
    converted_keys CONSTANT text[] := ARRAY['movement', 'interaction', 'emitter'];
    map RECORD;
    entry RECORD;
    phase RECORD;
    new_objects jsonb;
    new_phases jsonb;
    -- The objects as they are in the phase that was handled last, by ID: "old" and "new" properties.
    resolved jsonb;
    object jsonb;
    inherited jsonb;
    fields jsonb;
    changes jsonb;
    old_properties jsonb;
    new_properties jsonb;
    next_list jsonb;
    place text;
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
            new_properties := pg_temp.current_properties(old_properties, format('game_map %s, object %s', map.id, object ->> 'id'));
            IF new_properties <> old_properties THEN object := jsonb_set(object, '{properties}', new_properties); END IF;
            new_objects := new_objects || jsonb_build_array(object);
            resolved := resolved || jsonb_build_object(COALESCE(object ->> 'id', ''), jsonb_build_object('old', old_properties, 'new', new_properties));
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
                        IF changes ?| (converted_keys || 'visible'::text) THEN
                            RAISE EXCEPTION '%: it is changed, but earlier phases do not have it', place;
                        END IF;
                    ELSE
                        old_properties := pg_temp.with_changes(inherited -> 'old', changes);
                        new_properties := pg_temp.current_properties(old_properties, place);
                        changes := changes - 'visible';
                        FOREACH key IN ARRAY converted_keys LOOP
                            CONTINUE WHEN NULLIF(new_properties -> key, 'null')
                                IS NOT DISTINCT FROM NULLIF(pg_temp.with_changes(inherited -> 'new', changes) -> key, 'null');
                            changes := changes - key;
                            IF NULLIF(new_properties -> key, 'null') IS DISTINCT FROM NULLIF(inherited -> 'new' -> key, 'null') THEN
                                changes := changes || jsonb_build_object(key, new_properties -> key);
                            END IF;
                        END LOOP;
                        resolved := resolved || jsonb_build_object(object ->> 'id', jsonb_build_object(
                            'old', old_properties, 'new', pg_temp.with_changes(inherited -> 'new', changes)));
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
                    new_properties := pg_temp.current_properties(old_properties,
                        format('game_map %s, object %s in phase %s', map.id, object ->> 'id', phase.id #>> '{}'));
                    IF new_properties <> old_properties THEN object := jsonb_set(object, '{properties}', new_properties); END IF;
                    next_list := next_list || jsonb_build_array(object);
                    resolved := resolved || jsonb_build_object(COALESCE(object ->> 'id', ''), jsonb_build_object('old', old_properties, 'new', new_properties));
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

DROP FUNCTION pg_temp.current_properties(jsonb, text);
DROP FUNCTION pg_temp.with_changes(jsonb, jsonb);
