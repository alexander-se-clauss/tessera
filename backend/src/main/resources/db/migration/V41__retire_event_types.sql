-- Retires the event types npc, door, item, teleport, script and custom, the interactions of warps and checkpoints, and
-- the property "firesTriggerId" of events. All of them ran an interaction like a trigger event, so they become one with
-- the same ID, name, cell and settings. updated_at stays, because it decides which event of a cell is the topmost.
DO $$
DECLARE
    retired CONSTANT text[] := ARRAY['NPC', 'DOOR', 'ITEM', 'TELEPORT', 'SCRIPT', 'CUSTOM'];
    problems text;
BEGIN
    SELECT string_agg(format('map_event %s "%s" on map %s: %s', id, name, map_id, problem), E'\n' ORDER BY id) INTO problems
    FROM (
        SELECT id, name, map_id, CASE
            WHEN type <> ALL (retired || ARRAY['GAME_END', 'ADVANCE_STORY', 'WARP', 'TRIGGER', 'CHECKPOINT', 'MESSAGE', 'SOUND'])
                THEN format('the type %s is unknown.', type)
            WHEN type = ANY (retired) AND NOT runs
                THEN format('the type %s is retired, and without an item or trigger interaction no current event replaces it.', type)
            WHEN type IN ('WARP', 'CHECKPOINT') AND has_interaction AND NOT runs
                THEN format('no current event has the interaction of this %s.', type)
            -- The interaction would come back when the destination is cleared.
            WHEN type = 'WARP' AND has_interaction AND COALESCE(properties -> 'destination', 'null') <> 'null'
                THEN 'a warp cannot have a destination and an interaction.'
            -- After a respawn on its cell, a checkpoint waits until the player has left it. A trigger event does not.
            WHEN type = 'CHECKPOINT' AND has_interaction AND properties ->> 'activation' = 'on_enter'
                THEN 'no current event has the interaction of a checkpoint that runs when the player enters it.'
        END AS problem
        FROM (
            SELECT *,
                COALESCE(properties -> 'interaction', 'null') <> 'null' AS has_interaction,
                COALESCE(properties #>> '{interaction,type}' IN ('item', 'trigger'), false) AS runs
            FROM map_event
        ) AS event
    ) AS checked
    WHERE problem IS NOT NULL;

    IF problems IS NOT NULL THEN
        RAISE EXCEPTION E'Some events cannot be converted without changing the game:\n%', problems;
    END IF;

    UPDATE map_event SET type = 'TRIGGER'
    WHERE (type = ANY (retired) OR type IN ('WARP', 'CHECKPOINT')) AND properties #>> '{interaction,type}' IN ('item', 'trigger');

    -- The game sent it only if the interaction had no ID of its own.
    UPDATE map_event SET properties = jsonb_set(properties, '{interaction,triggerId}', properties -> 'firesTriggerId')
    WHERE type = 'TRIGGER'
        AND properties #>> '{interaction,type}' IN ('item', 'trigger')
        AND jsonb_typeof(properties -> 'firesTriggerId') = 'string' AND properties ->> 'firesTriggerId' <> ''
        AND (jsonb_typeof(properties #> '{interaction,triggerId}') IS DISTINCT FROM 'string' OR properties #>> '{interaction,triggerId}' = '');

    UPDATE map_event SET properties = properties - 'firesTriggerId' WHERE properties ? 'firesTriggerId';
END $$;
