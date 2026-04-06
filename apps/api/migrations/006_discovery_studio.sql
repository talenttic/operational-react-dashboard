CREATE TABLE IF NOT EXISTS discovery_sessions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  trigger_json TEXT NOT NULL,
  steps_json TEXT NOT NULL,
  decisions_json TEXT NOT NULL,
  outputs_json TEXT NOT NULL,
  pain_points_json TEXT NOT NULL,
  evidence_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by_user_id TEXT,
  updated_by_user_id TEXT
);

CREATE INDEX IF NOT EXISTS idx_discovery_sessions_updated_at ON discovery_sessions (updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_discovery_sessions_created_at ON discovery_sessions (created_at DESC);
