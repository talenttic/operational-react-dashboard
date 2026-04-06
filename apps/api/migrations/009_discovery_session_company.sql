ALTER TABLE discovery_sessions ADD COLUMN company_name TEXT;
ALTER TABLE discovery_sessions ADD COLUMN company_display_name TEXT;
ALTER TABLE discovery_sessions ADD COLUMN company_visible_to_client INTEGER NOT NULL DEFAULT 0;
