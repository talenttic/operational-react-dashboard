ALTER TABLE discovery_sessions ADD COLUMN report_summary TEXT;
ALTER TABLE discovery_sessions ADD COLUMN report_summary_visible_to_client INTEGER NOT NULL DEFAULT 0;
