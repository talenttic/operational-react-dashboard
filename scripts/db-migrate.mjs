import { existsSync, mkdirSync, readdirSync, readFileSync, copyFileSync } from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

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
const migrationsDir = path.resolve(projectRoot, "apps/api/migrations");
const backupDir = path.resolve(projectRoot, process.env.DB_BACKUP_DIR ?? "apps/api/data/backups");

mkdirSync(path.dirname(sqlitePath), { recursive: true });
mkdirSync(backupDir, { recursive: true });

const migrationFiles = readdirSync(migrationsDir)
  .filter((file) => /^\d+_.+\.sql$/i.test(file))
  .sort((left, right) => left.localeCompare(right));

if (migrationFiles.length === 0) {
  // eslint-disable-next-line no-console
  console.log("No migration files found.");
  process.exit(0);
}

let backupPath = "";
if (existsSync(sqlitePath)) {
  const timestamp = now().replace(/[:.]/g, "-");
  backupPath = path.join(backupDir, `pre-migrate-${timestamp}.sqlite`);
  copyFileSync(sqlitePath, backupPath);
  // eslint-disable-next-line no-console
  console.log(`Created pre-migration backup: ${backupPath}`);
}

const db = new DatabaseSync(sqlitePath);

try {
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = db
    .prepare("SELECT version FROM schema_migrations ORDER BY version")
    .all();
  const applied = new Set(appliedRows.map((row) => Number(row.version)));

  let maxVersion = 0;
  for (const file of migrationFiles) {
    const [prefix] = file.split("_");
    const version = Number(prefix);
    if (!Number.isFinite(version) || version <= 0) {
      throw new Error(`Invalid migration filename: ${file}`);
    }
    if (version > maxVersion) {
      maxVersion = version;
    }
    if (applied.has(version)) {
      continue;
    }

    const sql = readFileSync(path.join(migrationsDir, file), "utf8");
    db.exec("BEGIN");
    try {
      db.exec(sql);
      db.prepare(
        "INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)",
      ).run(version, file, now());
      db.exec("COMMIT");
      // eslint-disable-next-line no-console
      console.log(`Applied migration ${version}: ${file}`);
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }

  db.exec(`PRAGMA user_version = ${maxVersion};`);
  // eslint-disable-next-line no-console
  console.log(`Migration complete. Current schema version: ${maxVersion}`);
} catch (error) {
  if (backupPath) {
    copyFileSync(backupPath, sqlitePath);
    // eslint-disable-next-line no-console
    console.error(`Migration failed. Database restored from backup: ${backupPath}`);
  } else {
    // eslint-disable-next-line no-console
    console.error("Migration failed.");
  }
  throw error;
} finally {
  db.close();
}
