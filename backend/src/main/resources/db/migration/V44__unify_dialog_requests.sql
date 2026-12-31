-- Dialogs of events have one list of what the player must have and gives: "requests". The older fields "requires" and
-- "cost" become entries of it, in the order in which the game has read them: the item, the minimum of rupees, the price
-- and then the stored entries. The required checkpoint moves to "checkpointId" next to the list.
-- From now on, a dialog that breaks the rules for the places of checks and rewards is no longer played.

/* Every step and answer of a dialog. A step has no answer number. */
CREATE VIEW pg_temp.dialog_exchange AS
WITH node AS (
    SELECT event.id AS event_id, event.name, event.map_id, entry.number AS step, entry.value AS exchange
    FROM map_event AS event
    CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(event.properties #> '{dialog,nodes}')
        WHEN 'array' THEN event.properties #> '{dialog,nodes}' ELSE '[]' END) WITH ORDINALITY AS entry(value, number)
)
SELECT event_id, name, map_id, step, NULL::bigint AS answer, exchange FROM node
UNION ALL
SELECT event_id, name, map_id, step, choice.number, choice.value
FROM node
CROSS JOIN LATERAL jsonb_array_elements(CASE jsonb_typeof(exchange -> 'choices')
    WHEN 'array' THEN exchange -> 'choices' ELSE '[]' END) WITH ORDINALITY AS choice(value, number);

/* The entries for the older fields. Zero rupees are no condition. */
CREATE FUNCTION pg_temp.older_requests(exchange jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN COALESCE(exchange #> '{requires,itemId}', 'null') = 'null' THEN '[]'
            ELSE jsonb_build_array(jsonb_build_object('itemType', 'equipment', 'itemId', exchange #> '{requires,itemId}', 'amount', 1, 'action', 'check')) END
        || CASE WHEN COALESCE(exchange #> '{requires,minRupees}', 'null') IN ('null', '0') THEN '[]'
            ELSE jsonb_build_array(jsonb_build_object('itemType', 'rupee', 'amount', exchange #> '{requires,minRupees}', 'action', 'check')) END
        || CASE WHEN COALESCE(exchange -> 'cost', 'null') IN ('null', '0') THEN '[]'
            ELSE jsonb_build_array(jsonb_build_object('itemType', 'rupee', 'amount', exchange -> 'cost', 'action', 'handover')) END
$$;

CREATE FUNCTION pg_temp.current_exchange(exchange jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN jsonb_typeof(exchange) <> 'object' OR NOT exchange ?| ARRAY['requires', 'cost'] THEN exchange
        ELSE exchange - 'requires' - 'cost'
            || CASE WHEN pg_temp.older_requests(exchange) = '[]' THEN '{}'
                ELSE jsonb_build_object('requests', pg_temp.older_requests(exchange) || COALESCE(NULLIF(exchange -> 'requests', 'null'), '[]')) END
            || CASE WHEN COALESCE(exchange #> '{requires,checkpointId}', 'null') = 'null' THEN '{}'
                ELSE jsonb_build_object('checkpointId', exchange #> '{requires,checkpointId}') END
    END
$$;

DO $$
DECLARE
    problems text;
BEGIN
    SELECT string_agg(format('map_event %s "%s" on map %s, dialog step %s%s: %s', event_id, name, map_id, step, ', answer ' || answer, problem),
        E'\n' ORDER BY event_id, step, answer NULLS FIRST) INTO problems
    FROM (
        SELECT event_id, name, map_id, step, answer, CASE
            WHEN COALESCE(jsonb_typeof(exchange -> 'requires'), 'null') NOT IN ('null', 'object')
                    OR jsonb_typeof(exchange -> 'requires') = 'object' AND (exchange -> 'requires') - ARRAY['itemId', 'checkpointId', 'minRupees'] <> '{}'
                THEN 'the requirements have an unknown form.'
            WHEN COALESCE(jsonb_typeof(exchange #> '{requires,itemId}'), 'null') NOT IN ('null', 'string')
                    OR exchange #>> '{requires,itemId}' !~ '\S' OR length(exchange #>> '{requires,itemId}') > 120
                THEN 'the required item is not valid.'
            WHEN COALESCE(jsonb_typeof(exchange #> '{requires,checkpointId}'), 'null') NOT IN ('null', 'number')
                    OR exchange #>> '{requires,checkpointId}' !~ '^\d{1,18}$'
                THEN 'the required checkpoint is not valid.'
            WHEN COALESCE(jsonb_typeof(exchange #> '{requires,minRupees}'), 'null') NOT IN ('null', 'number')
                    OR exchange #>> '{requires,minRupees}' !~ '^\d{1,4}$'
                    OR COALESCE(jsonb_typeof(exchange -> 'cost'), 'null') NOT IN ('null', 'number')
                    OR exchange ->> 'cost' !~ '^\d{1,4}$'
                THEN 'rupees must be a whole number from 0 to 9999.'
            WHEN exchange ?| ARRAY['requires', 'cost'] AND COALESCE(jsonb_typeof(exchange -> 'requests'), 'null') NOT IN ('null', 'array')
                THEN 'the requests are not a list.'
            WHEN COALESCE(exchange -> 'cost', 'null') NOT IN ('null', '0')
                    AND jsonb_path_exists(exchange, '$.requests[*] ? (@.itemType == "rupee" && @.action == "handover")')
                THEN 'it charges rupees in two ways, as "cost" and in "requests".'
            WHEN jsonb_typeof(pg_temp.current_exchange(exchange) -> 'requests') = 'array'
                    AND jsonb_array_length(pg_temp.current_exchange(exchange) -> 'requests') > 20
                THEN 'it has more than 20 requests.'
            WHEN jsonb_typeof(exchange -> 'rewards') = 'array' AND exchange -> 'rewards' <> '[]' AND COALESCE(exchange -> 'nextId', 'null') <> 'null'
                THEN 'a reward can only be given where the dialog ends.'
        END AS problem
        FROM pg_temp.dialog_exchange
        WHERE jsonb_typeof(exchange) = 'object'
        UNION ALL
        SELECT event_id, name, map_id, step, NULL, 'a step and its answers can check something or give a reward, but not both.'
        FROM pg_temp.dialog_exchange
        WHERE jsonb_typeof(exchange) = 'object'
        GROUP BY event_id, name, map_id, step
        HAVING bool_or(jsonb_typeof(exchange -> 'rewards') = 'array' AND exchange -> 'rewards' <> '[]')
            AND bool_or(COALESCE(exchange #> '{requires,itemId}', 'null') <> 'null'
                OR COALESCE(exchange #> '{requires,checkpointId}', 'null') <> 'null'
                OR COALESCE(exchange #> '{requires,minRupees}', 'null') NOT IN ('null', '0')
                OR jsonb_path_exists(exchange, '$.requests[*] ? (@.action == "check")'))
    ) AS checked
    WHERE problem IS NOT NULL;

    IF problems IS NOT NULL THEN
        RAISE EXCEPTION E'Some dialogs cannot be converted without changing the game:\n%', problems;
    END IF;
END $$;

UPDATE map_event SET properties = jsonb_set(properties, '{dialog,nodes}', (
    SELECT jsonb_agg(CASE WHEN jsonb_typeof(node -> 'choices') = 'array' AND node -> 'choices' <> '[]'
        THEN jsonb_set(pg_temp.current_exchange(node), '{choices}',
            (SELECT jsonb_agg(pg_temp.current_exchange(choice) ORDER BY position) FROM jsonb_array_elements(node -> 'choices') WITH ORDINALITY AS answer(choice, position)))
        ELSE pg_temp.current_exchange(node) END ORDER BY number)
    FROM jsonb_array_elements(properties #> '{dialog,nodes}') WITH ORDINALITY AS step(node, number)))
WHERE id IN (SELECT event_id FROM pg_temp.dialog_exchange WHERE jsonb_typeof(exchange) = 'object' AND exchange ?| ARRAY['requires', 'cost']);

DROP VIEW pg_temp.dialog_exchange;
DROP FUNCTION pg_temp.current_exchange(jsonb);
DROP FUNCTION pg_temp.older_requests(jsonb);
