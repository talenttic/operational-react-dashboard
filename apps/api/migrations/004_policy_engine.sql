-- Policy Engine Plugin Tables
-- This migration adds the core tables for policy engine functionality

-- Policy rules table
CREATE TABLE IF NOT EXISTS policy_rules (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive', 'archived')),
  conditions TEXT NOT NULL, -- JSON object defining policy conditions
  actions TEXT NOT NULL, -- JSON array of actions to take
  priority INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Policy evaluations table
CREATE TABLE IF NOT EXISTS policy_evaluations (
  id TEXT PRIMARY KEY,
  rule_id TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT NOT NULL,
  action TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  evaluation_result TEXT NOT NULL CHECK(evaluation_result IN ('allow', 'deny', 'audit')),
  evaluation_details TEXT NOT NULL, -- JSON object with evaluation details
  created_at TEXT NOT NULL,
  FOREIGN KEY (rule_id) REFERENCES policy_rules(id) ON DELETE CASCADE
);

-- Policy violations table
CREATE TABLE IF NOT EXISTS policy_violations (
  id TEXT PRIMARY KEY,
  evaluation_id TEXT NOT NULL,
  violation_type TEXT NOT NULL,
  violation_details TEXT NOT NULL, -- JSON object with violation details
  severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high', 'critical')),
  remediation TEXT, -- JSON object with remediation steps
  created_at TEXT NOT NULL,
  FOREIGN KEY (evaluation_id) REFERENCES policy_evaluations(id) ON DELETE CASCADE
);

-- Policy gates table
CREATE TABLE IF NOT EXISTS policy_gates (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  gate_type TEXT NOT NULL CHECK(gate_type IN ('pre-deployment', 'post-deployment', 'runtime')),
  rules TEXT NOT NULL, -- JSON array of rule IDs
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'inactive', 'archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Policy gate evaluations table
CREATE TABLE IF NOT EXISTS policy_gate_evaluations (
  id TEXT PRIMARY KEY,
  gate_id TEXT NOT NULL,
  evaluation_context TEXT NOT NULL, -- JSON object with evaluation context
  overall_result TEXT NOT NULL CHECK(overall_result IN ('pass', 'fail', 'partial')),
  evaluation_details TEXT NOT NULL, -- JSON array of individual rule results
  created_at TEXT NOT NULL,
  FOREIGN KEY (gate_id) REFERENCES policy_gates(id) ON DELETE CASCADE
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_policy_rules_status ON policy_rules (status);
CREATE INDEX IF NOT EXISTS idx_policy_rules_priority ON policy_rules (priority);
CREATE INDEX IF NOT EXISTS idx_policy_rules_created_at ON policy_rules (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_policy_evaluations_rule_id ON policy_evaluations (rule_id);
CREATE INDEX IF NOT EXISTS idx_policy_evaluations_resource ON policy_evaluations (resource_type, resource_id);
CREATE INDEX IF NOT EXISTS idx_policy_evaluations_subject_id ON policy_evaluations (subject_id);
CREATE INDEX IF NOT EXISTS idx_policy_evaluations_result ON policy_evaluations (evaluation_result);
CREATE INDEX IF NOT EXISTS idx_policy_evaluations_created_at ON policy_evaluations (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_policy_violations_evaluation_id ON policy_violations (evaluation_id);
CREATE INDEX IF NOT EXISTS idx_policy_violations_type ON policy_violations (violation_type);
CREATE INDEX IF NOT EXISTS idx_policy_violations_severity ON policy_violations (severity);
CREATE INDEX IF NOT EXISTS idx_policy_violations_created_at ON policy_violations (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_policy_gates_status ON policy_gates (status);
CREATE INDEX IF NOT EXISTS idx_policy_gates_type ON policy_gates (gate_type);
CREATE INDEX IF NOT EXISTS idx_policy_gates_created_at ON policy_gates (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_policy_gate_evaluations_gate_id ON policy_gate_evaluations (gate_id);
CREATE INDEX IF NOT EXISTS idx_policy_gate_evaluations_result ON policy_gate_evaluations (overall_result);
CREATE INDEX IF NOT EXISTS idx_policy_gate_evaluations_created_at ON policy_gate_evaluations (created_at DESC);