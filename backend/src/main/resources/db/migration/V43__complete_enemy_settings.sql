-- Enemy types and placed enemies that were stored before a setting existed do not have it. They get the value that the
-- editor, the preview and the backend used for a missing one, so that every setting can be required from now on.

-- Nothing can be assumed for a setting that has only some of its values. All three were always stored as a whole.
DO $$
DECLARE
    incomplete RECORD;
BEGIN
    SELECT id, reason INTO incomplete FROM (
        SELECT id, CASE
            WHEN jsonb_typeof(config) <> 'object' THEN 'configuration'
            WHEN jsonb_typeof(config -> 'movement') <> 'null' AND (config #>> '{movement,type}' = 'stand'
                OR config #>> '{movement,type}' = 'wander' AND jsonb_typeof(config #> '{movement,radius}') = 'number'
                OR config #>> '{movement,type}' = 'patrol' AND config #>> '{movement,axis}' IN ('horizontal', 'vertical')
                    AND jsonb_typeof(config #> '{movement,distance}') = 'number') IS NOT TRUE THEN 'movement'
            WHEN jsonb_typeof(config -> 'collisionBox') <> 'null' AND (jsonb_typeof(config #> '{collisionBox,width}') = 'number'
                AND jsonb_typeof(config #> '{collisionBox,height}') = 'number' AND jsonb_typeof(config #> '{collisionBox,offsetX}') = 'number'
                AND jsonb_typeof(config #> '{collisionBox,offsetY}') = 'number') IS NOT TRUE THEN 'collision box'
            WHEN jsonb_typeof(config -> 'senses') <> 'null' AND (jsonb_typeof(config #> '{senses,range}') = 'number'
                AND jsonb_typeof(config #> '{senses,giveUpRange}') = 'number' AND jsonb_typeof(config #> '{senses,needsClearView}') = 'boolean'
                AND config #>> '{senses,reaction}' IN ('turn', 'follow')
                AND jsonb_typeof(config #> '{senses,followSpeed}') = 'number') IS NOT TRUE THEN 'senses'
        END AS reason
        FROM enemy_type
    ) AS checked
    WHERE reason IS NOT NULL ORDER BY id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'enemy_type % has an incomplete %. Correct it before updating.', incomplete.id, incomplete.reason;
    END IF;
END $$;

-- Null is a value only for the senses: such an enemy does not notice the player.
UPDATE enemy_type
SET config = config || missing.settings
FROM (
    SELECT enemy_type.id, jsonb_object_agg(setting.name, setting.value) AS settings
    FROM enemy_type
    CROSS JOIN jsonb_each('{
        "moveSpeed": 2.0,
        "collisionBox": {"width": 12, "height": 10, "offsetX": 2, "offsetY": 6},
        "movement": {"type": "stand", "radius": null, "axis": null, "distance": null},
        "touchDamage": 0,
        "hitPoints": 1,
        "immuneTags": [],
        "senses": null,
        "attacks": [],
        "sounds": {},
        "drops": {"heart": 0, "rupee1": 0, "rupee5": 0, "rupee10": 0}
    }') AS setting (name, value)
    WHERE COALESCE(enemy_type.config -> setting.name, 'null') = 'null'
    GROUP BY enemy_type.id
) AS missing
WHERE enemy_type.id = missing.id AND config || missing.settings <> config;

-- An enemy without a setting for its return comes back on leaving the map. In "changed" of a story phase, null sets the
-- field to nothing, which meant the same. A change without the field still follows the earlier phases.
CREATE FUNCTION pg_temp.with_returns(placements jsonb) RETURNS jsonb LANGUAGE sql AS $$
    SELECT CASE WHEN jsonb_typeof(placements) = 'array' THEN (
        SELECT COALESCE(jsonb_agg(CASE WHEN jsonb_typeof(item) = 'object' AND COALESCE(item -> 'returns', 'null') = 'null'
            THEN item || '{"returns": "on_room_exit"}' ELSE item END ORDER BY position), '[]')
        FROM jsonb_array_elements(placements) WITH ORDINALITY AS list (item, position)) ELSE placements END
$$;

CREATE FUNCTION pg_temp.with_changed_returns(changes jsonb) RETURNS jsonb LANGUAGE sql AS $$
    SELECT CASE WHEN jsonb_typeof(changes) = 'array' THEN (
        SELECT COALESCE(jsonb_agg(CASE WHEN item #> '{fields,returns}' = 'null'
            THEN jsonb_set(item, '{fields,returns}', '"on_room_exit"') ELSE item END ORDER BY position), '[]')
        FROM jsonb_array_elements(changes) WITH ORDINALITY AS list (item, position)) ELSE changes END
$$;

-- The new version rejects changes that are based on the old placements.
UPDATE game_map
SET version = version + 1, enemies = converted.enemies, phases = converted.phases
FROM (
    SELECT id, pg_temp.with_returns(enemies) AS enemies, (
        SELECT COALESCE(jsonb_agg(CASE WHEN jsonb_typeof(phase -> 'enemies') = 'object' THEN jsonb_set(phase, '{enemies}',
            phase -> 'enemies'
                || CASE WHEN phase -> 'enemies' ? 'added' THEN jsonb_build_object('added', pg_temp.with_returns(phase #> '{enemies,added}')) ELSE '{}' END
                || CASE WHEN phase -> 'enemies' ? 'changed' THEN jsonb_build_object('changed', pg_temp.with_changed_returns(phase #> '{enemies,changed}')) ELSE '{}' END)
            ELSE phase END ORDER BY position), '[]')
        FROM jsonb_array_elements(game_map.phases) WITH ORDINALITY AS list (phase, position)
    ) AS phases
    FROM game_map
) AS converted
WHERE game_map.id = converted.id AND (game_map.enemies <> converted.enemies OR game_map.phases <> converted.phases);

DROP FUNCTION pg_temp.with_returns(jsonb);
DROP FUNCTION pg_temp.with_changed_returns(jsonb);
