-- Every stored item names its current type: loot, required items of transitions and events, and the items of dialogs.
-- Until now, the game accepted other names for a type, and took "custom" with the ID of a project item for that item.
-- IDs stay as they are, also if a quest item has an ID such as "rubie". Whatever is not clear stops the migration.

/* The IDs of the items that the project defines. */
CREATE FUNCTION pg_temp.item_ids(equipment jsonb) RETURNS text[] LANGUAGE sql AS $$
    SELECT ARRAY(SELECT item ->> 'id' FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(equipment -> 'items') = 'array' THEN equipment -> 'items' ELSE '[]' END) AS item)
$$;

/* Null stays null, because nothing was chosen yet. "place" names the item if its type is unknown. */
CREATE FUNCTION pg_temp.current_type(old_type text, item_id text, item_ids text[], place text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    result text := regexp_replace(lower(regexp_replace(old_type, '^\s+|\s+$', '', 'g')), '[\s-]+', '_', 'g');
BEGIN
    result := CASE
        WHEN result IN ('key', 'smallkey', 'dungeon_key') THEN 'small_key'
        WHEN result = 'bosskey' THEN 'boss_key'
        WHEN result IN ('rubie', 'rupees') THEN 'rupee'
        WHEN result IN ('heart_piece', 'heartpiece') THEN 'heart'
        WHEN result = 'custom' AND item_id = ANY (item_ids) THEN 'equipment'
        ELSE result
    END;
    IF result <> ALL (ARRAY['rupee', 'heart', 'small_key', 'boss_key', 'heart_container', 'equipment', 'map', 'compass', 'custom']) THEN
        RAISE EXCEPTION '%: the item type "%" is unknown', place, old_type;
    END IF;
    RETURN result;
END $$;

/* The loot and the required item in the properties of an object. */
CREATE FUNCTION pg_temp.current_properties(old jsonb, item_ids text[], place text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    result jsonb := old;
    loot jsonb := old -> 'interaction';
    needed jsonb := old #> '{transitionRule,requirement}';
    loot_type text;
    older_type text;
BEGIN
    IF loot ->> 'type' = 'collect' THEN
        loot_type := pg_temp.current_type(loot ->> 'lootType', loot ->> 'itemId', item_ids, place);
        -- The older names of these two fields were only read if the current ones were missing.
        older_type := pg_temp.current_type(NULLIF(loot ->> 'itemType', ''), loot ->> 'itemId', item_ids, place);
        IF loot_type <> older_type THEN RAISE EXCEPTION '%: lootType and itemType of its loot differ', place; END IF;
        IF COALESCE(loot -> 'amount', 'null') <> 'null' AND (jsonb_typeof(loot -> 'amount') <> 'number'
            OR loot -> 'amount' <> COALESCE(NULLIF(loot -> 'lootAmount', 'null'), loot -> 'amount')) THEN
            RAISE EXCEPTION '%: lootAmount and amount of its loot differ', place;
        END IF;
        IF COALESCE(loot_type, older_type) IS NOT NULL THEN
            loot := loot || jsonb_build_object('lootType', COALESCE(loot_type, older_type));
        END IF;
        IF COALESCE(loot -> 'amount', 'null') <> 'null' THEN loot := loot || jsonb_build_object('lootAmount', loot -> 'amount'); END IF;
        result := jsonb_set(result, '{interaction}', loot - ARRAY['itemType', 'amount']);
    END IF;
    IF needed ->> 'item' IS NOT NULL THEN
        result := jsonb_set(result, '{transitionRule,requirement,item}',
            to_jsonb(pg_temp.current_type(needed ->> 'item', needed ->> 'itemId', item_ids, place)));
    END IF;
    RETURN result;
END $$;

/* A list of placed objects ("path" is "properties"), or of their changes in a phase ("fields,properties"). */
CREATE FUNCTION pg_temp.current_objects(old jsonb, path text[], item_ids text[], place text) RETURNS jsonb LANGUAGE sql AS $$
    SELECT CASE WHEN jsonb_typeof(old) = 'array' THEN (
        SELECT COALESCE(jsonb_agg(CASE WHEN jsonb_typeof(object #> path) = 'object'
            THEN jsonb_set(object, path, pg_temp.current_properties(object #> path, item_ids, format(place, object ->> 'id')))
            ELSE object END ORDER BY position), '[]')
        FROM jsonb_array_elements(old) WITH ORDINALITY AS list (object, position)
    ) ELSE old END
$$;

/* The requests and rewards of a dialog step or answer. The API never accepted other names here. */
CREATE FUNCTION pg_temp.current_exchange(old jsonb, item_ids text[], place text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    result jsonb := old;
    field text;
    entry RECORD;
    new_type text;
BEGIN
    FOREACH field IN ARRAY ARRAY['requests', 'rewards'] LOOP
        CONTINUE WHEN jsonb_typeof(old -> field) IS DISTINCT FROM 'array';
        FOR entry IN SELECT item, position - 1 AS index FROM jsonb_array_elements(old -> field) WITH ORDINALITY AS list (item, position) LOOP
            new_type := pg_temp.current_type(entry.item ->> 'itemType', entry.item ->> 'itemId', item_ids, place);
            CONTINUE WHEN new_type IS NOT DISTINCT FROM entry.item ->> 'itemType';
            IF entry.item ->> 'itemType' <> 'custom' THEN
                RAISE EXCEPTION '%: the item type "%" is unknown', place, entry.item ->> 'itemType';
            END IF;
            -- The player owns a project item once, so the dialog could never check, take or give several.
            IF entry.item -> 'amount' IS DISTINCT FROM '1' THEN
                RAISE EXCEPTION '%: the amount of the project item "%" must be 1', place, entry.item ->> 'itemId';
            END IF;
            result := jsonb_set(result, ARRAY[field, entry.index::text, 'itemType'], to_jsonb(new_type));
        END LOOP;
    END LOOP;
    RETURN result;
END $$;

DO $$
DECLARE
    map RECORD;
    event RECORD;
    entry RECORD;
    answer RECORD;
    ids text[];
    new_objects jsonb;
    new_phases jsonb;
    new_properties jsonb;
    place text;
    list text;
BEGIN
    FOR map IN
        SELECT game_map.id, game_map.objects, game_map.phases, project.equipment
        FROM game_map JOIN project ON project.id = game_map.project_id ORDER BY game_map.id
    LOOP
        ids := pg_temp.item_ids(map.equipment);
        new_objects := pg_temp.current_objects(map.objects, '{properties}', ids, format('game_map %s, object %%s', map.id));
        new_phases := map.phases;
        FOR entry IN SELECT phase, position - 1 AS index FROM jsonb_array_elements(map.phases) WITH ORDINALITY AS phases (phase, position) LOOP
            place := format('game_map %s, object %%s in phase %s', map.id, entry.phase ->> 'phaseId');
            FOREACH list IN ARRAY ARRAY['added', 'changed'] LOOP
                CONTINUE WHEN jsonb_typeof(entry.phase #> ARRAY['objects', list]) IS DISTINCT FROM 'array';
                new_phases := jsonb_set(new_phases, ARRAY[entry.index::text, 'objects', list], pg_temp.current_objects(
                    entry.phase #> ARRAY['objects', list], CASE list WHEN 'added' THEN '{properties}' ELSE '{fields,properties}' END::text[], ids, place));
            END LOOP;
        END LOOP;
        -- The new version rejects changes that are based on the old objects.
        IF new_objects <> map.objects OR new_phases <> map.phases THEN
            UPDATE game_map SET version = version + 1, objects = new_objects, phases = new_phases WHERE id = map.id;
        END IF;
    END LOOP;

    -- updated_at stays, because it decides which event of a cell is the topmost.
    FOR event IN
        SELECT map_event.id, map_event.map_id, map_event.type, map_event.properties, project.equipment
        FROM map_event JOIN game_map ON game_map.id = map_event.map_id JOIN project ON project.id = game_map.project_id
        WHERE map_event.type IN ('TRIGGER', 'MESSAGE') ORDER BY map_event.id
    LOOP
        ids := pg_temp.item_ids(event.equipment);
        place := format('map_event %s on map %s', event.id, event.map_id);
        new_properties := event.properties;
        IF event.type = 'TRIGGER' AND event.properties #>> '{interaction,type}' = 'item' AND event.properties #>> '{interaction,itemType}' IS NOT NULL THEN
            new_properties := jsonb_set(new_properties, '{interaction,itemType}', to_jsonb(pg_temp.current_type(
                event.properties #>> '{interaction,itemType}', event.properties #>> '{interaction,itemId}', ids, place)));
        END IF;
        IF event.type = 'MESSAGE' AND jsonb_typeof(event.properties #> '{dialog,nodes}') = 'array' THEN
            FOR entry IN
                SELECT node, position - 1 AS index FROM jsonb_array_elements(event.properties #> '{dialog,nodes}') WITH ORDINALITY AS nodes (node, position)
            LOOP
                new_properties := jsonb_set(new_properties, ARRAY['dialog', 'nodes', entry.index::text], pg_temp.current_exchange(entry.node, ids, place));
                CONTINUE WHEN jsonb_typeof(entry.node -> 'choices') IS DISTINCT FROM 'array';
                FOR answer IN SELECT choice, position - 1 AS index FROM jsonb_array_elements(entry.node -> 'choices') WITH ORDINALITY AS choices (choice, position) LOOP
                    new_properties := jsonb_set(new_properties, ARRAY['dialog', 'nodes', entry.index::text, 'choices', answer.index::text],
                        pg_temp.current_exchange(answer.choice, ids, place));
                END LOOP;
            END LOOP;
        END IF;
        IF new_properties <> event.properties THEN UPDATE map_event SET properties = new_properties WHERE id = event.id; END IF;
    END LOOP;
END $$;

DROP FUNCTION pg_temp.current_exchange(jsonb, text[], text);
DROP FUNCTION pg_temp.current_objects(jsonb, text[], text[], text);
DROP FUNCTION pg_temp.current_properties(jsonb, text[], text);
DROP FUNCTION pg_temp.current_type(text, text, text[], text);
DROP FUNCTION pg_temp.item_ids(jsonb);
