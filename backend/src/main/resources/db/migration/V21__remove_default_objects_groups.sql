-- Every tileset had a protected default group "Objects" (ID "objects"). Whether tiles are objects depends on the type
-- of the tileset now. The tiles stay in the tileset image, so maps and placed objects do not change.
--
-- * Background tilesets: the default group is deleted.
-- * Object tilesets: it is deleted when it is empty, otherwise it becomes a normal group.
-- * Changing the type of a tileset could turn all its groups into default groups. If there are several, the ones
--   with tiles belong to the user. They become normal groups with new IDs.
WITH entry AS (
    SELECT tileset.id AS tileset_id,
           tileset.type AS tileset_type,
           item.position,
           item.content - 'system' #- '{metadata,systemRole}' AS content,
           COALESCE(item.content ->> 'id' = 'objects', false)
               OR COALESCE(item.content -> 'system' = 'true'::jsonb, false) AS is_default,
           COALESCE(item.content -> 'tiles', '[]'::jsonb) IN ('[]'::jsonb, 'null'::jsonb)
               AND COALESCE(item.content -> 'tileRefs', '[]'::jsonb) IN ('[]'::jsonb, 'null'::jsonb) AS is_empty
    FROM tileset
    CROSS JOIN LATERAL jsonb_array_elements(tileset.editor_groups) WITH ORDINALITY AS item (content, position)
),
counted AS (
    SELECT entry.*, count(*) FILTER (WHERE is_default) OVER (PARTITION BY tileset_id) AS defaults
    FROM entry
),
kept AS (
    SELECT tileset_id,
           jsonb_agg(
               CASE WHEN is_default AND defaults > 1
                   THEN content || jsonb_build_object('id', gen_random_uuid()::text)
                   ELSE content
               END ORDER BY position
           ) FILTER (WHERE NOT is_default OR (NOT is_empty AND (defaults > 1 OR tileset_type = 'object'))) AS groups
    FROM counted
    GROUP BY tileset_id
)
UPDATE tileset
SET editor_groups = COALESCE(kept.groups, '[]'::jsonb)
FROM kept
WHERE kept.tileset_id = tileset.id;
