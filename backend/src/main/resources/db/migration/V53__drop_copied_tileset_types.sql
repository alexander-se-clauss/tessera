-- The column "type" says whether a tileset has tiles for the background or for objects. The key "type" in the metadata repeated it.
DO $$
DECLARE
    other RECORD;
BEGIN
    SELECT id, name, type, metadata -> 'type' AS copy INTO other FROM tileset
    WHERE metadata -> 'type' NOT IN ('null', to_jsonb(type)) ORDER BY id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'tileset % "%": its type is "%", but its metadata has the type %. Choose the type in the tileset dialog again.',
            other.id, other.name, other.type, other.copy;
    END IF;
END $$;

-- updated_at stays, because it decides the order of the tilesets.
UPDATE tileset SET metadata = metadata - 'type' WHERE metadata ? 'type';
