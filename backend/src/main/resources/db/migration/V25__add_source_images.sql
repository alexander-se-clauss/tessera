-- Original images that tiles are cut from. Each file is stored once per project, whatever its name is.
-- A tile refers to its image in "tile_map" of its tileset: "source": {"imageId", "x", "y", "width", "height"}.
CREATE TABLE source_image (
    id BIGSERIAL PRIMARY KEY,
    project_id BIGINT NOT NULL REFERENCES project (id) ON DELETE CASCADE,
    sha256 VARCHAR(64) NOT NULL,
    file_name VARCHAR(255) NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    image_url TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_source_image_project_sha256 UNIQUE (project_id, sha256)
);
