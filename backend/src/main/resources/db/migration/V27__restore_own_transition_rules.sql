-- Restores the rules that V25.1 set aside. They replace the ones that V26 copied from the tile.
UPDATE game_map
SET objects = (
    SELECT jsonb_agg(CASE WHEN item.content #> '{properties,ownTransitionRules}' IS NULL THEN item.content
        ELSE jsonb_set(item.content, '{properties}',
            (item.content -> 'properties') - 'ownTransitionRules'
                || jsonb_build_object('transitionRules', item.content #> '{properties,ownTransitionRules}'))
        END ORDER BY item.position)
    FROM jsonb_array_elements(game_map.objects) WITH ORDINALITY AS item (content, position)
)
WHERE jsonb_typeof(objects) = 'array'
  AND objects @? '$[*].properties.ownTransitionRules';
