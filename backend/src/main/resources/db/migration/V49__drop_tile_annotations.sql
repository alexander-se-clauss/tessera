-- Some databases have a column that no migration creates and nothing uses.
DO $$
DECLARE
    filled bigint;
BEGIN
    IF NOT EXISTS (
        SELECT FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'tileset' AND column_name = 'tile_annotations'
    ) THEN RETURN; END IF;
    -- Dynamic, because the column does not exist in a new database.
    EXECUTE 'SELECT id FROM tileset WHERE tile_annotations <> ''{}'' ORDER BY id LIMIT 1' INTO filled;
    IF filled IS NOT NULL THEN
        RAISE EXCEPTION 'tileset %: its tile_annotations are not empty and would be lost', filled;
    END IF;
    ALTER TABLE tileset DROP COLUMN tile_annotations;
END $$;
