-- The named story phases in their order: {"revision": 1, "phases": [{"id": "<uuid>", "name": "Search"}]}.
-- They follow the built-in phase "Standard", which is not stored. NULL means that there is only this one.
ALTER TABLE project ADD COLUMN story jsonb;
