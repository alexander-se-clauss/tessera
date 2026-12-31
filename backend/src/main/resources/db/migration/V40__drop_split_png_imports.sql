-- The import that split a PNG into one file per tile is gone. Its rows cannot be converted here, because a composed
-- tileset needs a new image file. Nothing is dropped as long as one of them exists.
LOCK TABLE tileset, asset_import, extracted_tile, tile_group, tileset_tile IN ACCESS EXCLUSIVE MODE;

DO $$
DECLARE
    found_id BIGINT;
    found_type TEXT;
    import_table TEXT;
BEGIN
    SELECT id INTO found_id FROM tileset WHERE source_import_id IS NOT NULL ORDER BY id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'tileset % still belongs to an asset import', found_id;
    END IF;

    SELECT id INTO found_id FROM tileset WHERE image_url LIKE '/assets/imports/%' ORDER BY id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'tileset % still uses an image of an asset import', found_id;
    END IF;

    FOREACH import_table IN ARRAY ARRAY['tileset_tile', 'tile_group', 'extracted_tile', 'asset_import'] LOOP
        EXECUTE format('SELECT min(id) FROM %I', import_table) INTO found_id;
        IF found_id IS NOT NULL THEN
            RAISE EXCEPTION '% % still exists', import_table, found_id;
        END IF;
    END LOOP;

    SELECT id, asset_type INTO found_id, found_type FROM tileset
    WHERE upper(asset_type) NOT IN ('ENVIRONMENT', 'CHARACTER') ORDER BY id LIMIT 1;
    IF FOUND THEN
        RAISE EXCEPTION 'tileset % has the unknown asset type "%"', found_id, found_type;
    END IF;
END $$;

ALTER TABLE tileset DROP COLUMN source_import_id;
DROP TABLE tileset_tile, tile_group, extracted_tile, asset_import;

-- V3 gave "environment" to the tilesets that existed before it. The application only reads the upper case names.
UPDATE tileset SET asset_type = upper(asset_type) WHERE asset_type <> upper(asset_type);
ALTER TABLE tileset ALTER COLUMN asset_type SET DEFAULT 'ENVIRONMENT';
