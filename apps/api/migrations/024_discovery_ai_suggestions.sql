CREATE TABLE IF NOT EXISTS discovery_ai_suggestions (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  step_id TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  created_by_user_id TEXT,
  updated_by_user_id TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES discovery_sessions(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_discovery_ai_suggestions_unique
  ON discovery_ai_suggestions (session_id, step_id, kind);
CREATE INDEX IF NOT EXISTS idx_discovery_ai_suggestions_session
  ON discovery_ai_suggestions (session_id, created_at DESC);
