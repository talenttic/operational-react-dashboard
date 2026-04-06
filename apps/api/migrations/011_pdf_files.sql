CREATE TABLE IF NOT EXISTS pdf_files (
  id TEXT PRIMARY KEY,
  template_id TEXT NOT NULL,
  title TEXT NOT NULL,
  source_type TEXT,
  source_id TEXT,
  file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  metadata_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  created_by_user_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_pdf_files_created_at ON pdf_files (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_pdf_files_source ON pdf_files (source_type, source_id);
