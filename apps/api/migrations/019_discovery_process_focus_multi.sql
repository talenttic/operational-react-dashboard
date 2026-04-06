ALTER TABLE discovery_sessions ADD COLUMN process_focus_teams_json TEXT;
ALTER TABLE discovery_sessions ADD COLUMN process_focus_primary TEXT;
ALTER TABLE discovery_sessions ADD COLUMN process_focus_auto_primary INTEGER NOT NULL DEFAULT 1;

UPDATE discovery_sessions
SET process_focus_teams_json = CASE
  WHEN process_focus_team IS NOT NULL AND trim(process_focus_team) <> '' THEN '["' || replace(process_focus_team, '"', '') || '"]'
  ELSE '[]'
END,
process_focus_primary = COALESCE(process_focus_primary, process_focus_team)
WHERE process_focus_teams_json IS NULL;
