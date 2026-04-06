ALTER TABLE discovery_sessions ADD COLUMN project_handler_name TEXT;
ALTER TABLE discovery_sessions ADD COLUMN project_handler_address TEXT;
ALTER TABLE discovery_sessions ADD COLUMN project_handler_email TEXT;
ALTER TABLE discovery_sessions ADD COLUMN project_handler_phone TEXT;
ALTER TABLE discovery_sessions ADD COLUMN project_handler_visible_to_client INTEGER NOT NULL DEFAULT 0;
ALTER TABLE discovery_sessions ADD COLUMN automation_description TEXT;
ALTER TABLE discovery_sessions ADD COLUMN automation_visible_to_client INTEGER NOT NULL DEFAULT 0;
