ALTER TABLE discovery_invites ADD COLUMN token_encrypted TEXT;
ALTER TABLE discovery_invites ADD COLUMN recipient_email TEXT;
ALTER TABLE discovery_invites ADD COLUMN last_sent_at TEXT;
ALTER TABLE discovery_invites ADD COLUMN send_count INTEGER NOT NULL DEFAULT 0;
