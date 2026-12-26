-- Templates for enemies. A sprite that is still used cannot be deleted, so there is no cascade from the tileset.
CREATE TABLE enemy_type (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id BIGINT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    sprite_id BIGINT NOT NULL REFERENCES tileset(id),
    name VARCHAR(120) NOT NULL,
    config JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_enemy_type_project_id ON enemy_type(project_id);
CREATE INDEX idx_enemy_type_sprite_id ON enemy_type(sprite_id);

-- The enemies that are placed on a map.
ALTER TABLE game_map ADD COLUMN enemies JSONB NOT NULL DEFAULT '[]';
