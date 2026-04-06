import type { DatabaseSync } from "node:sqlite";

type RowMapper<T> = (row: Record<string, unknown>) => T;

export const getQaGenerationJob = <T>(
  db: DatabaseSync,
  jobId: string,
  mapGenerationJobRow: RowMapper<T>,
): T => {
  const row = db.prepare("SELECT * FROM qa_generation_jobs WHERE id = ?").get(jobId) as
    | Record<string, unknown>
    | undefined;
  if (!row) {
    throw new Error("qa_generation_job_not_found");
  }
  return mapGenerationJobRow(row);
};
