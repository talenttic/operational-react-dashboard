ALTER TABLE discovery_sessions ADD COLUMN status TEXT NOT NULL DEFAULT 'draft';

CREATE TABLE IF NOT EXISTS discovery_session_comments (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  author_user_id TEXT,
  author_email TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES discovery_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_discovery_comments_session ON discovery_session_comments (session_id, created_at DESC);

CREATE TABLE IF NOT EXISTS discovery_invites (
  id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  created_by_user_id TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  revoked_at TEXT,
  FOREIGN KEY (session_id) REFERENCES discovery_sessions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_discovery_invites_session ON discovery_invites (session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_discovery_invites_expires ON discovery_invites (expires_at);
