UPDATE game_map m
SET enemies = (
    SELECT jsonb_agg(placement || jsonb_build_object(
        'returns', COALESCE(t.config ->> 'returns', 'on_room_exit')
    ) ORDER BY position)
    FROM jsonb_array_elements(m.enemies) WITH ORDINALITY AS e(placement, position)
    LEFT JOIN enemy_type t ON t.id = (placement ->> 'enemyTypeId')::uuid
)
WHERE enemies <> '[]'::jsonb;

UPDATE enemy_type SET config = config - 'returns' WHERE config ? 'returns';
