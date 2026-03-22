import { copyFileSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import path from "node:path";

const loadEnvFromKnownRoots = () => {
  const rootFromNpm = process.env.INIT_CWD;
  const candidates = [
    rootFromNpm ? path.resolve(rootFromNpm, ".env") : null,
    path.resolve(process.cwd(), ".env"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      process.loadEnvFile(candidate);
      return;
    } catch {
      // Try next.
    }
  }
};

const now = () => new Date().toISOString();

const projectRoot = process.env.INIT_CWD ? path.resolve(process.env.INIT_CWD) : process.cwd();
loadEnvFromKnownRoots();

const sqlitePath = path.resolve(projectRoot, process.env.SQLITE_PATH ?? "apps/api/data/app.sqlite");
const backupDir = path.resolve(projectRoot, process.env.DB_BACKUP_DIR ?? "apps/api/data/backups");

mkdirSync(path.dirname(sqlitePath), { recursive: true });
mkdirSync(backupDir, { recursive: true });

const argBackup = process.argv.find((arg) => arg.startsWith("--backup="));
const explicitBackupPath = argBackup ? path.resolve(projectRoot, argBackup.split("=")[1] ?? "") : "";

let selectedBackup = explicitBackupPath;
if (!selectedBackup) {
  const allBackups = readdirSync(backupDir)
    .filter((file) => file.endsWith(".sqlite"))
    .sort((left, right) => right.localeCompare(left));
  const preferred = allBackups.filter((file) => file.startsWith("pre-migrate-"));
  const candidates = preferred.length > 0 ? preferred : allBackups;
  if (candidates.length === 0) {
    throw new Error(`No backup files found in ${backupDir}`);
  }
  selectedBackup = path.join(backupDir, candidates[0]);
}

if (!existsSync(selectedBackup)) {
  throw new Error(`Backup file not found: ${selectedBackup}`);
}

if (existsSync(sqlitePath)) {
  const snapshotPath = path.join(
    backupDir,
    `pre-rollback-${now().replace(/[:.]/g, "-")}.sqlite`,
  );
  copyFileSync(sqlitePath, snapshotPath);
  // eslint-disable-next-line no-console
  console.log(`Created current DB snapshot before rollback: ${snapshotPath}`);
}

copyFileSync(selectedBackup, sqlitePath);
// eslint-disable-next-line no-console
console.log(`Rollback complete. Restored DB from backup: ${selectedBackup}`);
