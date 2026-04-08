ALTER TABLE discovery_sessions ADD COLUMN design_pack_id TEXT;
ALTER TABLE discovery_sessions ADD COLUMN design_pack_data_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE discovery_sessions ADD COLUMN design_pack_ignored_json TEXT NOT NULL DEFAULT '[]';
