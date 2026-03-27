import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type ComplianceDomain = "auth" | "admin" | "rbac" | "plugin" | "system";
type ComplianceStatus = "success" | "failure";

type ComplianceEvent = {
  id: string;
  timestamp: string;
  domain: ComplianceDomain;
  action: string;
  status: ComplianceStatus;
  actor: string | null;
  source: string;
  detail: string;
};

type ComplianceControl = {
  id: string;
  name: string;
  status: "healthy" | "warning";
  detail: string;
  lastCheckedAt: string;
};

type ComplianceReportRecord = {
  id: string;
  format: "csv" | "json";
  filterSnapshot: string;
  rowCount: number;
  fileRef: string;
  status: "ready";
  createdByUserId: string | null;
  createdByEmail: string | null;
  createdAt: string;
};

class ComplianceCenterStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS compliance_reports (
        id TEXT PRIMARY KEY,
        format TEXT NOT NULL,
        filter_snapshot TEXT NOT NULL,
        row_count INTEGER NOT NULL,
        file_ref TEXT NOT NULL,
        status TEXT NOT NULL,
        created_by_user_id TEXT,
        created_by_email TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_compliance_reports_created_at ON compliance_reports(created_at DESC);
    `);
  }

  listEvents(input: {
    limit: number;
    domain?: string;
    actor?: string;
    query?: string;
    from?: string;
    to?: string;
  }): ComplianceEvent[] {
    const fetchCap = Math.max(input.limit * 4, 200);
    const events: ComplianceEvent[] = [
      ...this.listActivityEvents(fetchCap, input.from, input.to),
      ...this.listRbacEvents(fetchCap, input.from, input.to),
      ...this.listAppLogEvents(fetchCap, input.from, input.to),
    ];

    const actorFilter = input.actor?.trim().toLowerCase() || "";
    const queryFilter = input.query?.trim().toLowerCase() || "";
    const domainFilter = input.domain?.trim().toLowerCase() || "";

    const filtered = events.filter((event) => {
      if (domainFilter && event.domain !== domainFilter) {
        return false;
      }
      if (actorFilter && !(event.actor ?? "").toLowerCase().includes(actorFilter)) {
        return false;
      }
      if (
        queryFilter &&
        !(
          event.action.toLowerCase().includes(queryFilter) ||
          event.detail.toLowerCase().includes(queryFilter) ||
          event.source.toLowerCase().includes(queryFilter)
        )
      ) {
        return false;
      }
      return true;
    });

    return filtered
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, input.limit);
  }

  private listActivityEvents(limit: number, from?: string, to?: string): ComplianceEvent[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (from) {
      conditions.push("timestamp >= ?");
      params.push(from);
    }
    if (to) {
      conditions.push("timestamp <= ?");
      params.push(to);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            timestamp,
            category,
            action,
            status,
            actor_email AS actorEmail
          FROM activity_audit_logs
          ${whereClause}
          ORDER BY timestamp DESC
          LIMIT ?
        `,
      )
      .all(...params, limit) as Array<{
      id: string;
      timestamp: string;
      category: string;
      action: string;
      status: string;
      actorEmail: string | null;
    }>;

    return rows.map((row) => ({
      id: row.id,
      timestamp: row.timestamp,
      domain: row.category === "admin" ? "admin" : "auth",
      action: row.action,
      status: row.status === "failure" ? "failure" : "success",
      actor: row.actorEmail,
      source: "activity_audit",
      detail: `${row.category} activity audit event`,
    }));
  }

  private listRbacEvents(limit: number, from?: string, to?: string): ComplianceEvent[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (from) {
      conditions.push("timestamp >= ?");
      params.push(from);
    }
    if (to) {
      conditions.push("timestamp <= ?");
      params.push(to);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            timestamp,
            action,
            actor_email AS actorEmail,
            entity_type AS entityType
          FROM rbac_audit_logs
          ${whereClause}
          ORDER BY timestamp DESC
          LIMIT ?
        `,
      )
      .all(...params, limit) as Array<{
      id: string;
      timestamp: string;
      action: string;
      actorEmail: string;
      entityType: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      timestamp: row.timestamp,
      domain: "rbac",
      action: row.action,
      status: "success",
      actor: row.actorEmail,
      source: "rbac_audit",
      detail: `RBAC change on ${row.entityType}`,
    }));
  }

  private listAppLogEvents(limit: number, from?: string, to?: string): ComplianceEvent[] {
    const conditions: string[] = [];
    const params: Array<string | number> = [];
    if (from) {
      conditions.push("timestamp >= ?");
      params.push(from);
    }
    if (to) {
      conditions.push("timestamp <= ?");
      params.push(to);
    }
    const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            timestamp,
            source,
            method,
            path,
            status_code AS statusCode,
            actor_email AS actorEmail,
            message
          FROM app_logs
          ${whereClause}
          ORDER BY timestamp DESC
          LIMIT ?
        `,
      )
      .all(...params, limit) as Array<{
      id: string;
      timestamp: string;
      source: string;
      method: string;
      path: string;
      statusCode: number | null;
      actorEmail: string | null;
      message: string;
    }>;

    return rows.map((row) => ({
      id: row.id,
      timestamp: row.timestamp,
      domain: row.source.startsWith("plugin.") ? "plugin" : "system",
      action: `${row.method} ${row.path}`,
      status: (row.statusCode ?? 200) >= 400 ? "failure" : "success",
      actor: row.actorEmail,
      source: row.source,
      detail: row.message,
    }));
  }

  listControls(limit: number): ComplianceControl[] {
    const now = new Date().toISOString();
    const recentWindow = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

    const recentAuthActivity = this.count(
      "SELECT COUNT(1) AS total FROM activity_audit_logs WHERE category = 'auth' AND timestamp >= ?",
      [recentWindow],
    );
    const recentRbacActivity = this.count(
      "SELECT COUNT(1) AS total FROM rbac_audit_logs WHERE timestamp >= ?",
      [recentWindow],
    );
    const recentPluginLogs = this.count(
      "SELECT COUNT(1) AS total FROM app_logs WHERE source LIKE 'plugin.%' AND timestamp >= ?",
      [recentWindow],
    );
    const recentExports = this.count(
      "SELECT COUNT(1) AS total FROM compliance_reports WHERE created_at >= ?",
      [recentWindow],
    );

    const controls: ComplianceControl[] = [
      {
        id: "ctrl-auth-audit-stream",
        name: "Authentication Audit Stream",
        status: recentAuthActivity > 0 ? "healthy" : "warning",
        detail: `${recentAuthActivity} auth audit events in the last 7 days`,
        lastCheckedAt: now,
      },
      {
        id: "ctrl-rbac-audit-stream",
        name: "RBAC Audit Stream",
        status: recentRbacActivity > 0 ? "healthy" : "warning",
        detail: `${recentRbacActivity} RBAC audit events in the last 7 days`,
        lastCheckedAt: now,
      },
      {
        id: "ctrl-plugin-event-capture",
        name: "Plugin Event Capture",
        status: recentPluginLogs > 0 ? "healthy" : "warning",
        detail: `${recentPluginLogs} plugin log entries in the last 7 days`,
        lastCheckedAt: now,
      },
      {
        id: "ctrl-compliance-export-readiness",
        name: "Compliance Export Readiness",
        status: "healthy",
        detail: `${recentExports} compliance exports generated in the last 7 days`,
        lastCheckedAt: now,
      },
    ];

    return controls.slice(0, Math.max(1, Math.min(limit, controls.length)));
  }

  createExport(input: {
    format: "csv" | "json";
    filterSnapshot: Record<string, string>;
    rowCount: number;
    createdByUserId: string | null;
    createdByEmail: string | null;
  }): ComplianceReportRecord {
    const now = new Date().toISOString();
    const id = `compliance_report_${randomUUID()}`;
    const fileRef = `compliance://reports/${id}.${input.format}`;
    const record: ComplianceReportRecord = {
      id,
      format: input.format,
      filterSnapshot: JSON.stringify(input.filterSnapshot ?? {}),
      rowCount: Math.max(0, Math.floor(input.rowCount)),
      fileRef,
      status: "ready",
      createdByUserId: input.createdByUserId,
      createdByEmail: input.createdByEmail,
      createdAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO compliance_reports (
            id,
            format,
            filter_snapshot,
            row_count,
            file_ref,
            status,
            created_by_user_id,
            created_by_email,
            created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        record.id,
        record.format,
        record.filterSnapshot,
        record.rowCount,
        record.fileRef,
        record.status,
        record.createdByUserId,
        record.createdByEmail,
        record.createdAt,
      );

    return record;
  }

  private count(statement: string, params: Array<string | number>): number {
    const row = this.db.prepare(statement).get(...params) as { total: number } | undefined;
    return Number(row?.total ?? 0);
  }
}

const storesByPath = new Map<string, ComplianceCenterStore>();

const getStore = (sqlitePath: string): ComplianceCenterStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new ComplianceCenterStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const parsePositiveInt = (value: unknown, fallback: number, max: number): number => {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) {
    return fallback;
  }
  return Math.min(Math.max(Math.floor(numeric), 1), max);
};

const safeText = (value: unknown): string | undefined => {
  if (typeof value !== "string") {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const safeIso = (value: unknown): string | undefined => {
  const text = safeText(value);
  if (!text) {
    return undefined;
  }
  const parsed = Date.parse(text);
  if (Number.isNaN(parsed)) {
    return undefined;
  }
  return new Date(parsed).toISOString();
};

const toStringMap = (value: unknown): Record<string, string> => {
  if (!value || typeof value !== "object") {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (typeof raw === "string") {
      out[key] = raw;
    } else if (typeof raw === "number" || typeof raw === "boolean") {
      out[key] = String(raw);
    }
  }
  return out;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/events", context.guards.permission("compliance:list"), (req, res) => {
    const limit = parsePositiveInt(req.query.limit, 200, 500);
    const items = store.listEvents({
      limit,
      domain: safeText(req.query.domain),
      actor: safeText(req.query.actor),
      query: safeText(req.query.query),
      from: safeIso(req.query.from),
      to: safeIso(req.query.to),
    });
    res.json({ data: { items } });
  });

  router.get("/controls", context.guards.permission("compliance:list"), (req, res) => {
    const limit = parsePositiveInt(req.query.limit, 20, 50);
    res.json({ data: { items: store.listControls(limit) } });
  });

  router.post("/reports/export", context.guards.permission("compliance:export"), (req, res) => {
    const format = req.body?.format === "csv" ? "csv" : "json";
    const filterSnapshot = toStringMap(req.body?.filters);
    const rowCount = Number.isFinite(Number(req.body?.rowCount)) ? Number(req.body?.rowCount) : 0;
    const authUser = (req as { authUser?: { id?: string; email?: string } }).authUser;

    const report = store.createExport({
      format,
      filterSnapshot,
      rowCount,
      createdByUserId: typeof authUser?.id === "string" ? authUser.id : null,
      createdByEmail: typeof authUser?.email === "string" ? authUser.email : null,
    });

    res.status(201).json({ ok: true, data: report });
  });

  return router;
};

export const complianceCenterApiPlugin: ApiPluginDefinition = {
  id: "compliance-center",
  mountPath: "/plugin/compliance",
  register: (app, context) => {
    app.use("/plugin/compliance", buildRouter(context));
  },
};
