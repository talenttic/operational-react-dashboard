ALTER TABLE discovery_sessions ADD COLUMN runtime_timeout_minutes INTEGER;
ALTER TABLE discovery_sessions ADD COLUMN runtime_max_runtime_minutes INTEGER;
ALTER TABLE discovery_sessions ADD COLUMN runtime_retry_count INTEGER;
ALTER TABLE discovery_sessions ADD COLUMN runtime_backoff_strategy TEXT;
ALTER TABLE discovery_sessions ADD COLUMN runtime_fail_fast INTEGER NOT NULL DEFAULT 0;
ALTER TABLE discovery_sessions ADD COLUMN runtime_concurrency_limit INTEGER;
