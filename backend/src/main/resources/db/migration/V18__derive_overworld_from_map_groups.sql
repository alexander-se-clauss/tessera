-- The editor already uses the group flag, including when a stale project save cleared the reference.
ALTER TABLE project DROP COLUMN overworld_group_id;
