ALTER TABLE discovery_sessions ADD COLUMN guardrail_override_reason TEXT;
ALTER TABLE discovery_sessions ADD COLUMN guardrail_override_at TEXT;
ALTER TABLE discovery_sessions ADD COLUMN guardrail_override_enabled INTEGER NOT NULL DEFAULT 0;
