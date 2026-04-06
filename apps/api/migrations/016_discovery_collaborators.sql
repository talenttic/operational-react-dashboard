ALTER TABLE discovery_invites ADD COLUMN collaborator_role TEXT NOT NULL DEFAULT 'owner';
ALTER TABLE discovery_invites ADD COLUMN created_by_invite_id TEXT;

UPDATE discovery_invites
SET collaborator_role = COALESCE(collaborator_role, 'owner');

CREATE INDEX IF NOT EXISTS idx_discovery_invites_created_by_invite ON discovery_invites (created_by_invite_id);
