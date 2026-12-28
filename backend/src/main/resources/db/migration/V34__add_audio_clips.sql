-- Music and sound effects of a project. The file is below "projects/{project_id}/audio" in the asset storage.
-- Settings refer to a clip as "custom:<id>", so that its name can change.
CREATE TABLE audio_clip (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id BIGINT NOT NULL REFERENCES project(id) ON DELETE CASCADE,
    name VARCHAR(120) NOT NULL,
    kind VARCHAR(16) NOT NULL CHECK (kind IN ('MUSIC', 'EFFECT')),
    format VARCHAR(8) NOT NULL CHECK (format IN ('MP3', 'WAV', 'OGG')),
    size_bytes BIGINT NOT NULL,
    audio_url TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_audio_clip_project_id ON audio_clip(project_id);
