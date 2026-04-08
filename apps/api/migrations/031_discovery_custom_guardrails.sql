ALTER TABLE discovery_sessions ADD COLUMN custom_guardrail_notes TEXT;
ALTER TABLE discovery_sessions ADD COLUMN custom_guardrail_rules_json TEXT NOT NULL DEFAULT '[]';
