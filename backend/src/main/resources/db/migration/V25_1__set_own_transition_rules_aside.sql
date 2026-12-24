-- V26 gives the rules of a tile to all placed objects. Objects whose rules were already set in the inspector must keep them.
-- They are set aside here, and V27 restores them.
UPDATE game_map
SET objects = (
    SELECT jsonb_agg(CASE WHEN item.content #> '{properties,transitionRules}' IS NULL THEN item.content
        ELSE jsonb_set(item.content, '{properties}',
            (item.content -> 'properties') - 'transitionRules'
                || jsonb_build_object('ownTransitionRules', item.content #> '{properties,transitionRules}'))
        END ORDER BY item.position)
    FROM jsonb_array_elements(game_map.objects) WITH ORDINALITY AS item (content, position)
)
WHERE jsonb_typeof(objects) = 'array'
  AND objects @? '$[*].properties.transitionRules';
