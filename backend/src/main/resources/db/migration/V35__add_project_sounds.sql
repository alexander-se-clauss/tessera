-- One sound per cue: {"rupee": "custom:<clip id>", "swing": "bundled:<id>", "footstep": "off"}. A missing cue is not set.
ALTER TABLE project ADD COLUMN sounds jsonb NOT NULL DEFAULT '{}';
