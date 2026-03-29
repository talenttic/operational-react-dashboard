CREATE TABLE IF NOT EXISTS qa_suites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('active', 'inactive')) DEFAULT 'active',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS qa_cases (
  id TEXT PRIMARY KEY,
  suite_id TEXT NOT NULL,
  title TEXT NOT NULL,
  use_case TEXT NOT NULL,
  expected_result TEXT NOT NULL,
  priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high', 'critical')) DEFAULT 'medium',
  tags_json TEXT NOT NULL DEFAULT '[]',
  playwright_map_json TEXT NOT NULL DEFAULT '{}',
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (suite_id) REFERENCES qa_suites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qa_cases_suite_id ON qa_cases (suite_id);
CREATE INDEX IF NOT EXISTS idx_qa_cases_suite_order ON qa_cases (suite_id, order_index);

CREATE TABLE IF NOT EXISTS qa_case_steps (
  id TEXT PRIMARY KEY,
  case_id TEXT NOT NULL,
  text TEXT NOT NULL,
  expected_step_result TEXT,
  order_index INTEGER NOT NULL DEFAULT 0,
  FOREIGN KEY (case_id) REFERENCES qa_cases(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qa_steps_case_id ON qa_case_steps (case_id);
CREATE INDEX IF NOT EXISTS idx_qa_steps_case_order ON qa_case_steps (case_id, order_index);

CREATE TABLE IF NOT EXISTS qa_runs (
  id TEXT PRIMARY KEY,
  suite_id TEXT NOT NULL,
  mode TEXT NOT NULL CHECK(mode IN ('manual', 'ai')) DEFAULT 'manual',
  executed_by_user_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('not_started', 'in_progress', 'passed', 'failed', 'blocked')) DEFAULT 'not_started',
  notes TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (suite_id) REFERENCES qa_suites(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qa_runs_suite_id ON qa_runs (suite_id);
CREATE INDEX IF NOT EXISTS idx_qa_runs_status ON qa_runs (status);
CREATE INDEX IF NOT EXISTS idx_qa_runs_updated_at ON qa_runs (updated_at);

CREATE TABLE IF NOT EXISTS qa_case_run_results (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  case_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('not_started', 'in_progress', 'passed', 'failed', 'blocked')) DEFAULT 'not_started',
  notes TEXT NOT NULL DEFAULT '',
  failure_reason TEXT,
  evidence_json TEXT NOT NULL DEFAULT '[]',
  updated_by_user_id TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES qa_runs(id) ON DELETE CASCADE,
  FOREIGN KEY (case_id) REFERENCES qa_cases(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_qa_case_result_unique ON qa_case_run_results (run_id, case_id);
CREATE INDEX IF NOT EXISTS idx_qa_case_result_status ON qa_case_run_results (status);
CREATE INDEX IF NOT EXISTS idx_qa_case_result_updated_at ON qa_case_run_results (updated_at);

CREATE TABLE IF NOT EXISTS qa_step_run_checks (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  case_id TEXT NOT NULL,
  step_id TEXT NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0,
  auto_checked INTEGER NOT NULL DEFAULT 0,
  failure_reason TEXT,
  updated_by_user_id TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES qa_runs(id) ON DELETE CASCADE,
  FOREIGN KEY (case_id) REFERENCES qa_cases(id) ON DELETE CASCADE,
  FOREIGN KEY (step_id) REFERENCES qa_case_steps(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_qa_step_check_unique ON qa_step_run_checks (run_id, step_id);
CREATE INDEX IF NOT EXISTS idx_qa_step_check_case ON qa_step_run_checks (run_id, case_id);

CREATE TABLE IF NOT EXISTS qa_generation_jobs (
  id TEXT PRIMARY KEY,
  requested_by_user_id TEXT NOT NULL,
  prompt TEXT NOT NULL,
  scope_json TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'completed', 'failed')) DEFAULT 'queued',
  result_json TEXT,
  error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_qa_generation_jobs_status ON qa_generation_jobs (status);
CREATE INDEX IF NOT EXISTS idx_qa_generation_jobs_created ON qa_generation_jobs (created_at DESC);

CREATE TABLE IF NOT EXISTS qa_ai_execution_jobs (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('queued', 'running', 'completed', 'failed', 'cancelled')) DEFAULT 'queued',
  playwright_command TEXT NOT NULL,
  report_ref TEXT,
  trace_ref TEXT,
  video_ref TEXT,
  error TEXT,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (run_id) REFERENCES qa_runs(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_qa_ai_execution_jobs_run_id ON qa_ai_execution_jobs (run_id);
CREATE INDEX IF NOT EXISTS idx_qa_ai_execution_jobs_status ON qa_ai_execution_jobs (status);
