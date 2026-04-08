ALTER TABLE discovery_sessions ADD COLUMN guardrail_prerun_status TEXT;
ALTER TABLE discovery_sessions ADD COLUMN guardrail_prerun_at TEXT;
ALTER TABLE discovery_sessions ADD COLUMN guardrail_prerun_override_reason TEXT;
