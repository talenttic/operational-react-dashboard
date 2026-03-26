-- Approval Workflows Plugin Tables
-- This migration adds the core tables for approval workflow functionality

-- Approval workflows table
CREATE TABLE IF NOT EXISTS approval_workflows (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive', 'archived')),
  approvers TEXT NOT NULL, -- JSON array of user IDs
  conditions TEXT NOT NULL, -- JSON object defining conditions
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Approval requests table
CREATE TABLE IF NOT EXISTS approval_requests (
  id TEXT PRIMARY KEY,
  workflow_id TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  action TEXT NOT NULL,
  requester_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected', 'cancelled')),
  metadata TEXT NOT NULL, -- JSON object with request details
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  approved_at TEXT,
  rejected_at TEXT,
  FOREIGN KEY (workflow_id) REFERENCES approval_workflows(id) ON DELETE CASCADE,
  FOREIGN KEY (requester_id) REFERENCES app_users(id)
);

-- Approval decisions table
CREATE TABLE IF NOT EXISTS approval_decisions (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  approver_id TEXT NOT NULL,
  decision TEXT NOT NULL CHECK(decision IN ('approve', 'reject')),
  comments TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (request_id) REFERENCES approval_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (approver_id) REFERENCES app_users(id)
);

-- Approval notifications table
CREATE TABLE IF NOT EXISTS approval_notifications (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL,
  approver_id TEXT NOT NULL,
  notification_type TEXT NOT NULL CHECK(notification_type IN ('request', 'reminder', 'status_change')),
  sent_at TEXT NOT NULL,
  delivered_at TEXT,
  read_at TEXT,
  FOREIGN KEY (request_id) REFERENCES approval_requests(id) ON DELETE CASCADE,
  FOREIGN KEY (approver_id) REFERENCES app_users(id)
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_approval_workflows_status ON approval_workflows (status);
CREATE INDEX IF NOT EXISTS idx_approval_workflows_created_at ON approval_workflows (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_approval_requests_workflow_id ON approval_requests (workflow_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_status ON approval_requests (status);
CREATE INDEX IF NOT EXISTS idx_approval_requests_requester_id ON approval_requests (requester_id);
CREATE INDEX IF NOT EXISTS idx_approval_requests_created_at ON approval_requests (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_approval_requests_resource ON approval_requests (resource_type, resource_id);

CREATE INDEX IF NOT EXISTS idx_approval_decisions_request_id ON approval_decisions (request_id);
CREATE INDEX IF NOT EXISTS idx_approval_decisions_approver_id ON approval_decisions (approver_id);
CREATE INDEX IF NOT EXISTS idx_approval_decisions_created_at ON approval_decisions (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_approval_notifications_request_id ON approval_notifications (request_id);
CREATE INDEX IF NOT EXISTS idx_approval_notifications_approver_id ON approval_notifications (approver_id);
CREATE INDEX IF NOT EXISTS idx_approval_notifications_type ON approval_notifications (notification_type);
CREATE INDEX IF NOT EXISTS idx_approval_notifications_sent_at ON approval_notifications (sent_at DESC);