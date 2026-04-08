ALTER TABLE discovery_sessions ADD COLUMN debug_trace_level TEXT;
ALTER TABLE discovery_sessions ADD COLUMN debug_trace_correlation_id INTEGER NOT NULL DEFAULT 0;
ALTER TABLE discovery_sessions ADD COLUMN debug_trace_notes TEXT;
