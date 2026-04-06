ALTER TABLE discovery_invites ADD COLUMN verified_at TEXT;
ALTER TABLE discovery_invites ADD COLUMN verification_code_hash TEXT;
ALTER TABLE discovery_invites ADD COLUMN verification_expires_at TEXT;

CREATE TABLE IF NOT EXISTS discovery_invite_access_log (
  id TEXT PRIMARY KEY,
  invite_id TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  outcome TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_discovery_invite_access_token ON discovery_invite_access_log (token_hash, created_at DESC);
