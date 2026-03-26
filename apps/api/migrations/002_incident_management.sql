-- Incident Management Plugin Tables
-- This migration adds the core tables for incident management functionality

-- Incidents table
CREATE TABLE IF NOT EXISTS incidents (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  severity TEXT NOT NULL CHECK(severity IN ('critical', 'high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'investigating', 'resolved', 'closed')),
  assignee_id TEXT,
  reporter_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT,
  FOREIGN KEY (assignee_id) REFERENCES app_users(id),
  FOREIGN KEY (reporter_id) REFERENCES app_users(id)
);

-- Incident comments table
CREATE TABLE IF NOT EXISTS incident_comments (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES app_users(id)
);

-- Incident assignments table (for tracking assignment history)
CREATE TABLE IF NOT EXISTS incident_assignments (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL,
  assignee_id TEXT NOT NULL,
  assigned_by_id TEXT NOT NULL,
  assigned_at TEXT NOT NULL,
  unassigned_at TEXT,
  reason TEXT,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (assignee_id) REFERENCES app_users(id),
  FOREIGN KEY (assigned_by_id) REFERENCES app_users(id)
);

-- Incident status changes table (for audit trail)
CREATE TABLE IF NOT EXISTS incident_status_changes (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL,
  old_status TEXT NOT NULL,
  new_status TEXT NOT NULL,
  changed_by_id TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  reason TEXT,
  FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE,
  FOREIGN KEY (changed_by_id) REFERENCES app_users(id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_incidents_status ON incidents (status);
CREATE INDEX IF NOT EXISTS idx_incidents_severity ON incidents (severity);
CREATE INDEX IF NOT EXISTS idx_incidents_assignee_id ON incidents (assignee_id);
CREATE INDEX IF NOT EXISTS idx_incidents_reporter_id ON incidents (reporter_id);
CREATE INDEX IF NOT EXISTS idx_incidents_created_at ON incidents (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_incidents_resolved_at ON incidents (resolved_at);

CREATE INDEX IF NOT EXISTS idx_incident_comments_incident_id ON incident_comments (incident_id);
CREATE INDEX IF NOT EXISTS idx_incident_comments_user_id ON incident_comments (user_id);
CREATE INDEX IF NOT EXISTS idx_incident_comments_created_at ON incident_comments (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_incident_assignments_incident_id ON incident_assignments (incident_id);
CREATE INDEX IF NOT EXISTS idx_incident_assignments_assignee_id ON incident_assignments (assignee_id);
CREATE INDEX IF NOT EXISTS idx_incident_assignments_assigned_at ON incident_assignments (assigned_at DESC);

CREATE INDEX IF NOT EXISTS idx_incident_status_changes_incident_id ON incident_status_changes (incident_id);
CREATE INDEX IF NOT EXISTS idx_incident_status_changes_changed_by_id ON incident_status_changes (changed_by_id);
CREATE INDEX IF NOT EXISTS idx_incident_status_changes_changed_at ON incident_status_changes (changed_at DESC);