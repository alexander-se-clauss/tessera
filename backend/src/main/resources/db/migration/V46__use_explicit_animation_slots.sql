-- The slots of a tileset ("tile_map") name all frames of an animated tile, and its settings in a group repeat them once.
-- Until now, frames could also be the tiles to the right of the first one, or a second list with only the tile IDs.
-- A tile has the index row * columns + col. Tile IDs and slots stay as they are. Whatever is not clear stops the migration.

CREATE FUNCTION pg_temp.slot_index(slot text, columns int) RETURNS int LANGUAGE sql AS $$
    SELECT split_part(slot, ',', 2)::int * columns + split_part(slot, ',', 1)::int
$$;

/* A list with entries, or null. */
CREATE FUNCTION pg_temp.filled(list jsonb) RETURNS jsonb LANGUAGE sql AS $$
    SELECT CASE WHEN jsonb_typeof(list) = 'array' AND list <> '[]' THEN list END
$$;

/* The slots of all tiles, where each animated tile has its frames, their number and their duration. */
CREATE FUNCTION pg_temp.current_slots(tile_map jsonb, columns int, sheet text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    result jsonb := tile_map;
    tile RECORD;
    place text;
    frames jsonb;
    frame_count int;
    base_col int;
BEGIN
    FOR tile IN SELECT key AS slot, value AS data FROM jsonb_each(tile_map) ORDER BY key LOOP
        place := format('%s, tile %s', sheet, tile.slot);
        IF tile.slot !~ '^\d+,\d+$' THEN RAISE EXCEPTION '%: the slot is not a position', place; END IF;
        base_col := split_part(tile.slot, ',', 1)::int;
        -- Another tile would have the same index.
        IF base_col >= columns THEN RAISE EXCEPTION '%: the slot is outside of the % columns', place, columns; END IF;

        frames := pg_temp.filled(tile.data -> 'frameSlots');
        frame_count := CASE WHEN jsonb_typeof(tile.data -> 'frameCount') = 'number' THEN (tile.data ->> 'frameCount')::int END;
        IF tile.data -> 'animated' IS DISTINCT FROM 'true' THEN
            IF frame_count > 1 OR jsonb_array_length(frames) > 1 THEN RAISE EXCEPTION '%: the tile has frames, but is not animated', place; END IF;
            CONTINUE;
        END IF;

        IF frames IS NULL THEN
            frame_count := GREATEST(frame_count, 1);
            IF base_col + frame_count > columns THEN RAISE EXCEPTION '%: its % frames do not fit into the row', place, frame_count; END IF;
            SELECT jsonb_agg(jsonb_build_object('col', col, 'row', split_part(tile.slot, ',', 2)::int) ORDER BY col) INTO frames
            FROM generate_series(base_col, base_col + frame_count - 1) AS col;
            IF EXISTS (
                SELECT FROM jsonb_array_elements(frames) WITH ORDINALITY AS list (frame, position)
                WHERE position > 1 AND COALESCE((tile_map -> concat(frame ->> 'col', ',', frame ->> 'row')) ->> 'animated', 'false') <> 'false'
                   OR NOT tile_map ? concat(frame ->> 'col', ',', frame ->> 'row')
            ) THEN RAISE EXCEPTION '%: not all of its % frames exist', place, frame_count; END IF;
        END IF;

        IF EXISTS (
            SELECT FROM jsonb_array_elements(frames) AS frame
            WHERE COALESCE(concat(frame ->> 'col', ',', frame ->> 'row') !~ '^\d+,\d+$' OR (frame ->> 'col')::numeric >= columns, true)
        ) THEN RAISE EXCEPTION '%: a frame has no valid slot', place; END IF;
        IF concat(frames #>> '{0,col}', ',', frames #>> '{0,row}') <> tile.slot THEN RAISE EXCEPTION '%: the first frame is another tile', place; END IF;
        IF frame_count <> jsonb_array_length(frames) THEN
            RAISE EXCEPTION '%: frameCount is %, but frameSlots has % frames', place, frame_count, jsonb_array_length(frames);
        END IF;
        result := jsonb_set(result, ARRAY[tile.slot], tile.data || jsonb_build_object(
            'frameSlots', frames,
            'frameCount', jsonb_array_length(frames),
            -- Without a valid duration, the game used 120 ms.
            'frameDuration', CASE WHEN jsonb_typeof(tile.data -> 'frameDuration') = 'number' AND (tile.data ->> 'frameDuration')::numeric > 0
                THEN tile.data -> 'frameDuration' ELSE '120' END));
    END LOOP;
    RETURN result;
END $$;

/* The settings of one tile. "slot" is null if the tile is not known. */
CREATE FUNCTION pg_temp.current_settings(old jsonb, tile_id text, slot text, tile_map jsonb, columns int, place text) RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE
    -- The offsets were never applied, because they are already part of the image.
    result jsonb := old - ARRAY['animationFrameTileIds', 'sourceOffsetX', 'sourceOffsetY'];
    ids jsonb := pg_temp.filled(old -> 'animationFrameTileIds');
    frames jsonb := pg_temp.filled(old -> 'animationFrames');
    tile jsonb := tile_map -> slot;
    slot_indexes jsonb;
BEGIN
    IF tile IS NOT NULL THEN
        SELECT COALESCE(jsonb_agg(pg_temp.slot_index(concat(frame ->> 'col', ',', frame ->> 'row'), columns) ORDER BY position),
            jsonb_build_array(pg_temp.slot_index(slot, columns))) INTO slot_indexes
        FROM jsonb_array_elements(CASE WHEN tile -> 'animated' = 'true' THEN tile -> 'frameSlots' ELSE '[]' END) WITH ORDINALITY AS list (frame, position);
    END IF;

    IF ids IS NOT NULL AND frames IS NOT NULL THEN
        IF ids <> (SELECT jsonb_agg(frame -> 'tileId' ORDER BY position) FROM jsonb_array_elements(frames) WITH ORDINALITY AS list (frame, position)) THEN
            RAISE EXCEPTION '%: animationFrameTileIds and animationFrames differ', place;
        END IF;
    ELSIF ids IS NOT NULL THEN
        -- The list could leave out the tile itself. It has no indexes, so its IDs must be those of the slots.
        SELECT jsonb_agg(jsonb_build_object('tileId', index::int + 1, 'tileIndex', index::int, 'x', 0, 'y', 0) ORDER BY position) INTO frames
        FROM jsonb_array_elements_text(slot_indexes) WITH ORDINALITY AS list (index, position);
        IF frames IS NULL OR to_jsonb(tile_id::int) || (SELECT COALESCE(jsonb_agg(id ORDER BY position), '[]')
            FROM jsonb_array_elements(ids) WITH ORDINALITY AS list (id, position) WHERE id <> to_jsonb(tile_id::int))
            <> (SELECT jsonb_agg(frame -> 'tileId' ORDER BY position) FROM jsonb_array_elements(frames) WITH ORDINALITY AS list (frame, position)) THEN
            RAISE EXCEPTION '%: animationFrameTileIds and the slots of the tileset differ', place;
        END IF;
    END IF;

    IF frames IS NOT NULL THEN
        IF slot_indexes IS NOT NULL AND frames #>> '{0,tileId}' IS DISTINCT FROM tile_id THEN RAISE EXCEPTION '%: the first frame is another tile', place; END IF;
        IF slot_indexes <> (SELECT jsonb_agg(frame -> 'tileIndex' ORDER BY position) FROM jsonb_array_elements(frames) WITH ORDINALITY AS list (frame, position)) THEN
            RAISE EXCEPTION '%: animationFrames and the slots of the tileset differ', place;
        END IF;
        result := jsonb_set(result, '{animationFrames}',
            (SELECT jsonb_agg(frame || '{"x": 0, "y": 0}' ORDER BY position) FROM jsonb_array_elements(frames) WITH ORDINALITY AS list (frame, position)));
    END IF;
    IF jsonb_array_length(slot_indexes) > 1 AND COALESCE(old -> 'animationFrameDuration', 'null') NOT IN ('null', tile -> 'frameDuration') THEN
        RAISE EXCEPTION '%: animationFrameDuration and frameDuration of the tileset differ', place;
    END IF;
    RETURN result;
END $$;

DO $$
DECLARE
    sheet RECORD;
    item RECORD;
    setting RECORD;
    field text;
    place text;
    new_map jsonb;
    new_groups jsonb;
    refs jsonb;
    ref_slots jsonb;
    slot text;
    old_slot text;
BEGIN
    FOR sheet IN SELECT id, columns, tile_map, editor_groups FROM tileset ORDER BY id LOOP
        new_map := sheet.tile_map;
        IF jsonb_typeof(sheet.tile_map) = 'object' THEN new_map := pg_temp.current_slots(sheet.tile_map, sheet.columns, format('tileset %s', sheet.id)); END IF;
        new_groups := sheet.editor_groups;
        FOR item IN
            SELECT content, position - 1 AS index FROM jsonb_array_elements(pg_temp.filled(sheet.editor_groups)) WITH ORDINALITY AS list (content, position)
        LOOP
            refs := pg_temp.filled(item.content -> 'tileRefs');
            ref_slots := COALESCE(NULLIF(item.content -> 'tileRefSlots', 'null'), item.content -> 'tiles');
            FOREACH field IN ARRAY ARRAY['tileOverrides', 'unresolvedTileOverrides'] LOOP
                CONTINUE WHEN jsonb_typeof(item.content #> ARRAY['metadata', field]) IS DISTINCT FROM 'object';
                FOR setting IN SELECT key AS tile_id, value FROM jsonb_each(item.content #> ARRAY['metadata', field]) ORDER BY key LOOP
                    CONTINUE WHEN jsonb_typeof(setting.value) <> 'object';
                    place := format('tileset %s, group "%s", %s of tile %s', sheet.id, item.content ->> 'name', field, setting.tile_id);
                    slot := NULL;
                    IF field = 'tileOverrides' AND refs IS NULL AND setting.tile_id ~ '^[1-9]\d*$' THEN
                        -- Without references, the ID is that of the slot. Older ones counted only the used slots.
                        SELECT key INTO slot FROM jsonb_each(sheet.tile_map)
                        WHERE item.content -> 'tiles' ? key AND pg_temp.slot_index(key, sheet.columns) = setting.tile_id::int - 1;
                        SELECT key INTO old_slot FROM jsonb_each(sheet.tile_map)
                        ORDER BY pg_temp.slot_index(key, sheet.columns) OFFSET setting.tile_id::int - 1 LIMIT 1;
                        IF item.content -> 'tiles' ? old_slot AND old_slot IS DISTINCT FROM slot THEN
                            RAISE EXCEPTION '%: the ID can be tile % or the slot with this number', place, old_slot;
                        END IF;
                    ELSIF field = 'tileOverrides' AND jsonb_typeof(ref_slots) = 'array' AND jsonb_array_length(refs) = jsonb_array_length(ref_slots) THEN
                        -- A tile that was added in the open dialog has the ID that it got there.
                        SELECT CASE WHEN count(*) = 1 THEN min(ref_slots ->> (position - 1)::int) END INTO slot
                        FROM jsonb_array_elements(refs) WITH ORDINALITY AS list (ref, position) WHERE ref ->> 'tileId' = setting.tile_id;
                    END IF;
                    new_groups := jsonb_set(new_groups, ARRAY[item.index::text, 'metadata', field, setting.tile_id],
                        pg_temp.current_settings(setting.value, setting.tile_id, slot, new_map, sheet.columns, place));
                END LOOP;
            END LOOP;
        END LOOP;
        -- updated_at stays, because it decides the order of the tilesets.
        IF new_map <> sheet.tile_map OR new_groups <> sheet.editor_groups THEN
            UPDATE tileset SET tile_map = new_map, editor_groups = new_groups WHERE id = sheet.id;
        END IF;
    END LOOP;
END $$;

DROP FUNCTION pg_temp.current_settings(jsonb, text, text, jsonb, int, text);
DROP FUNCTION pg_temp.current_slots(jsonb, int, text);
DROP FUNCTION pg_temp.filled(jsonb);
DROP FUNCTION pg_temp.slot_index(text, int);
