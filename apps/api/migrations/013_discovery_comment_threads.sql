ALTER TABLE discovery_session_comments ADD COLUMN target_type TEXT NOT NULL DEFAULT 'session';
ALTER TABLE discovery_session_comments ADD COLUMN target_id TEXT;
ALTER TABLE discovery_session_comments ADD COLUMN thread_id TEXT NOT NULL DEFAULT '';
ALTER TABLE discovery_session_comments ADD COLUMN parent_id TEXT;
