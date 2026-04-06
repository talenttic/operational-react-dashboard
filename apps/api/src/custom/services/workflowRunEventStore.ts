import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { WorkflowRunEventType } from "@shared";

export type WorkflowRunEventRecord = {
  id: string;
  runId: string;
  correlationId: string;
  eventType: WorkflowRunEventType;
  stepId: string | null;
  payload: Record<string, unknown>;
  createdAt: string;
};

export type WorkflowRunEventStore = {
  record: (input: {
    runId: string;
    eventType: WorkflowRunEventType;
    payload: Record<string, unknown>;
    stepId?: string | null;
    correlationId?: string | null;
    correlationSourceJson?: string | null;
  }) => void;
  list: (runId: string, limit: number) => WorkflowRunEventRecord[];
};

const asCorrelationIdFromJson = (jsonValue: string | null | undefined): string | null => {
  if (!jsonValue) {
    return null;
  }

  try {
    const parsed = JSON.parse(jsonValue) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    const correlationId = (parsed as Record<string, unknown>).correlationId;
    if (typeof correlationId !== "string" || correlationId.trim().length < 1) {
      return null;
    }
    return correlationId.trim();
  } catch {
    return null;
  }
};

const resolveCorrelationId = (input: {
  db: DatabaseSync;
  tableName: string;
  runId: string;
  correlationId?: string | null;
  correlationSourceJson?: string | null;
  reuseLastCorrelationId: boolean;
}) => {
  if (typeof input.correlationId === "string" && input.correlationId.trim().length > 0) {
    return input.correlationId.trim();
  }

  if (input.reuseLastCorrelationId) {
    const existing = input.db
      .prepare(
        `
          SELECT correlation_id AS correlationId
          FROM ${input.tableName}
          WHERE run_id = ?
          ORDER BY created_at DESC
          LIMIT 1
        `,
      )
      .get(input.runId) as { correlationId?: string } | undefined;

    if (typeof existing?.correlationId === "string" && existing.correlationId.trim().length > 0) {
      return existing.correlationId.trim();
    }
  }

  const fromPayload = asCorrelationIdFromJson(input.correlationSourceJson);
  if (fromPayload) {
    return fromPayload;
  }

  return `corr_${randomUUID()}`;
};

export const createSqliteWorkflowRunEventStore = (input: {
  db: DatabaseSync;
  tableName: string;
  idPrefix: string;
  reuseLastCorrelationId?: boolean;
}): WorkflowRunEventStore => {
  const reuseLastCorrelationId = input.reuseLastCorrelationId ?? false;
  const indexName = `idx_${input.tableName}_run_id`;

  input.db.exec(`
    CREATE TABLE IF NOT EXISTS ${input.tableName} (
      id TEXT PRIMARY KEY,
      run_id TEXT NOT NULL,
      correlation_id TEXT NOT NULL,
      event_type TEXT NOT NULL,
      step_id TEXT,
      payload_json TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS ${indexName}
      ON ${input.tableName}(run_id, created_at DESC);
  `);

  return {
    record: (event) => {
      const now = new Date().toISOString();
      const correlationId = resolveCorrelationId({
        db: input.db,
        tableName: input.tableName,
        runId: event.runId,
        correlationId: event.correlationId,
        correlationSourceJson: event.correlationSourceJson,
        reuseLastCorrelationId,
      });

      input.db
        .prepare(
          `
            INSERT INTO ${input.tableName} (
              id, run_id, correlation_id, event_type, step_id, payload_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
          `,
        )
        .run(
          `${input.idPrefix}_${randomUUID()}`,
          event.runId,
          correlationId,
          event.eventType,
          event.stepId ?? null,
          JSON.stringify(event.payload),
          now,
        );
    },
    list: (runId, limit) => {
      const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(200, Math.floor(limit))) : 50;
      const rows = input.db
        .prepare(
          `
            SELECT
              id,
              run_id AS runId,
              correlation_id AS correlationId,
              event_type AS eventType,
              step_id AS stepId,
              payload_json AS payloadJson,
              created_at AS createdAt
            FROM ${input.tableName}
            WHERE run_id = ?
            ORDER BY created_at DESC
            LIMIT ?
          `,
        )
        .all(runId, safeLimit) as Array<{
        id: string;
        runId: string;
        correlationId: string;
        eventType: WorkflowRunEventType;
        stepId: string | null;
        payloadJson: string;
        createdAt: string;
      }>;

      return rows.map((row) => ({
        id: row.id,
        runId: row.runId,
        correlationId: row.correlationId,
        eventType: row.eventType,
        stepId: row.stepId,
        payload: JSON.parse(row.payloadJson) as Record<string, unknown>,
        createdAt: row.createdAt,
      }));
    },
  };
};
