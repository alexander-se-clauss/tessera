-- The settings of a group ("tileOverrides", by tile ID) could contain tiles of other groups, mostly their animations.
-- Only the settings of the tiles in the group stay. A tile is in the group if it has a position ("tileRefs") or a slot
-- ("tiles"); some tiles have a slot but no position. Tilesets without slots are left as they are.
UPDATE tileset
SET editor_groups = (
    SELECT jsonb_agg(
        CASE WHEN jsonb_typeof(item.content #> '{metadata,tileOverrides}') = 'object'
                  AND jsonb_typeof(item.content -> 'tiles') = 'array'
            THEN jsonb_set(item.content, '{metadata,tileOverrides}', COALESCE((
                SELECT jsonb_object_agg(setting.key, setting.value)
                FROM jsonb_each(item.content #> '{metadata,tileOverrides}') AS setting
                WHERE setting.key IN (
                    SELECT ref ->> 'tileId'
                    FROM jsonb_array_elements(
                        CASE WHEN jsonb_typeof(item.content -> 'tileRefs') = 'array' THEN item.content -> 'tileRefs' ELSE '[]' END
                    ) AS ref
                    WHERE ref ->> 'tileId' IS NOT NULL
                    UNION ALL
                    SELECT (split_part(slot, ',', 2)::int * GREATEST(tileset.columns, 1) + split_part(slot, ',', 1)::int + 1)::text
                    FROM jsonb_array_elements_text(item.content -> 'tiles') AS slot
                    WHERE slot ~ '^\d+,\d+$'
                )
            ), '{}'::jsonb))
            ELSE item.content
        END ORDER BY item.position)
    FROM jsonb_array_elements(tileset.editor_groups) WITH ORDINALITY AS item (content, position)
)
WHERE jsonb_typeof(editor_groups) = 'array'
  AND editor_groups <> '[]'::jsonb
  AND tile_map NOT IN ('{}'::jsonb, 'null'::jsonb);
