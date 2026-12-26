-- The player had a setting that showed "walk" and "idle" mirrored when one side had no state of its own. Now the state
-- of a side links to the one that it mirrors ("mirrorOf" is its ID). Where the setting had an effect, the sprite of the
-- player gets such a state.

-- The state that the preview used for a direction, with the same loose rules for names: the exact name first, then a
-- name that contains it, then the tag with the direction as name.
CREATE FUNCTION pg_temp.directional_state(states jsonb, base text, facing text) RETURNS jsonb
LANGUAGE sql AS $$
    SELECT ranked.content
    FROM (
        SELECT state.content, state.position,
               CASE
                   WHEN state.name = base || '_' || facing THEN 1
                   WHEN strpos(state.name, base || '_' || facing) > 0 OR strpos(state.name, facing || '_' || base) > 0 THEN 2
                   WHEN state.content ->> 'tag' = base
                       AND (state.name = facing OR starts_with(state.name, facing || '_') OR right(state.name, length(facing) + 1) = '_' || facing) THEN 3
               END AS priority
        FROM (
            SELECT item.content, item.position,
                   regexp_replace(lower(regexp_replace(item.content ->> 'name', '^\s+|\s+$', '', 'g')), '[\s-]+', '_', 'g') AS name
            FROM jsonb_array_elements(states) WITH ORDINALITY AS item (content, position)
        ) AS state
    ) AS ranked
    WHERE ranked.priority IS NOT NULL
    ORDER BY ranked.priority, ranked.position
    LIMIT 1
$$;

DO $$
DECLARE
    player record;
    side record;
    states jsonb;
    source jsonb;
BEGIN
    FOR player IN
        SELECT tileset.id AS sprite_id, tileset.metadata -> 'states' AS states, project.player_config -> 'mirrorMovements' AS mirror
        FROM project
        JOIN tileset ON tileset.project_id = project.id AND tileset.id::text = project.player_config ->> 'spriteId'
        WHERE jsonb_typeof(project.player_config -> 'mirrorMovements') = 'object'
          AND jsonb_typeof(tileset.metadata -> 'states') = 'array'
    LOOP
        states := player.states;
        FOR side IN
            SELECT base.name AS base, direction.source, direction.target
            FROM (VALUES ('walk', 1), ('idle', 2)) AS base (name, position)
            CROSS JOIN (VALUES ('leftToRight', 'left', 'right'), ('rightToLeft', 'right', 'left')) AS direction (setting, source, target)
            WHERE player.mirror ->> direction.setting = 'true'
            ORDER BY base.position
        LOOP
            source := pg_temp.directional_state(states, side.base, side.source);
            -- Without frames, there is nothing to mirror, and the link would keep the sprite from being saved.
            CONTINUE WHEN source IS NULL
                OR pg_temp.directional_state(states, side.base, side.target) IS NOT NULL
                OR source ->> 'id' IS NULL
                OR jsonb_typeof(source -> 'frames') IS DISTINCT FROM 'array'
                OR source -> 'frames' = '[]'::jsonb;
            states := states || jsonb_build_array(jsonb_build_object(
                'id', gen_random_uuid()::text,
                'name', side.base || '_' || side.target,
                'tag', COALESCE(source ->> 'tag', side.base),
                'frames', '[]'::jsonb,
                'mirrorOf', source ->> 'id'));
        END LOOP;
        IF states <> player.states THEN
            UPDATE tileset SET metadata = jsonb_set(metadata, '{states}', states) WHERE id = player.sprite_id;
        END IF;
    END LOOP;
END
$$;

DROP FUNCTION pg_temp.directional_state(jsonb, text, text);

UPDATE project SET player_config = player_config - 'mirrorMovements' WHERE player_config ? 'mirrorMovements';
