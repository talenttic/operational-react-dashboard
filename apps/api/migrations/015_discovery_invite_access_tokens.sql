ALTER TABLE discovery_invites ADD COLUMN access_token_hash TEXT;
ALTER TABLE discovery_invites ADD COLUMN access_token_expires_at TEXT;
ALTER TABLE discovery_invites ADD COLUMN access_token_last_used_at TEXT;
