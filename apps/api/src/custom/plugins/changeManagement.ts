import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type ChangeStatus = "draft" | "submitted" | "approved" | "deployed" | "rejected";

type ChangeRequest = {
  id: string;
  title: string;
  summary: string;
  owner: string;
  riskScore: number;
  status: ChangeStatus;
  maintenanceWindowId: string | null;
  createdAt: string;
  updatedAt: string;
};

type ChangeWindow = {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  updatedAt: string;
};

type ChangeEvent = {
  id: string;
  changeRequestId: string;
  action: string;
  actor: string | null;
  detail: string | null;
  createdAt: string;
};

class ChangeManagementStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS change_windows (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        starts_at TEXT NOT NULL,
        ends_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS change_requests (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        summary TEXT NOT NULL,
        owner TEXT NOT NULL,
        risk_score INTEGER NOT NULL,
        status TEXT NOT NULL,
        maintenance_window_id TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_change_requests_status ON change_requests(status);
      CREATE INDEX IF NOT EXISTS idx_change_requests_window ON change_requests(maintenance_window_id);

      CREATE TABLE IF NOT EXISTS change_events (
        id TEXT PRIMARY KEY,
        change_request_id TEXT NOT NULL,
        action TEXT NOT NULL,
        actor TEXT,
        detail TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_change_events_request ON change_events(change_request_id, created_at DESC);
    `);

    this.seedDefaultWindow();
  }

  private seedDefaultWindow() {
    const now = new Date().toISOString();
    const start = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    const end = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    this.db
      .prepare(
        `
          INSERT INTO change_windows (id, name, starts_at, ends_at, created_at, updated_at)
          VALUES ('window_default_maintenance', 'Default Maintenance Window', ?, ?, ?, ?)
          ON CONFLICT(id) DO NOTHING
        `,
      )
      .run(start, end, now, now);
  }

  private createEvent(input: {
    changeRequestId: string;
    action: string;
    actor: string | null;
    detail: string | null;
  }): ChangeEvent {
    const event: ChangeEvent = {
      id: `change_evt_${randomUUID()}`,
      changeRequestId: input.changeRequestId,
      action: input.action,
      actor: input.actor,
      detail: input.detail,
      createdAt: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
          INSERT INTO change_events (id, change_request_id, action, actor, detail, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        event.id,
        event.changeRequestId,
        event.action,
        event.actor,
        event.detail,
        event.createdAt,
      );

    return event;
  }

  listRequests(status?: ChangeStatus): ChangeRequest[] {
    if (!status) {
      return this.db
        .prepare(
          `
            SELECT
              id,
              title,
              summary,
              owner,
              risk_score AS riskScore,
              status,
              maintenance_window_id AS maintenanceWindowId,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM change_requests
            ORDER BY updated_at DESC
          `,
        )
        .all() as ChangeRequest[];
    }

    return this.db
      .prepare(
        `
          SELECT
            id,
            title,
            summary,
            owner,
            risk_score AS riskScore,
            status,
            maintenance_window_id AS maintenanceWindowId,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM change_requests
          WHERE status = ?
          ORDER BY updated_at DESC
        `,
      )
      .all(status) as ChangeRequest[];
  }

  listWindows(): ChangeWindow[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            starts_at AS startsAt,
            ends_at AS endsAt,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM change_windows
          ORDER BY starts_at ASC
        `,
      )
      .all() as ChangeWindow[];
  }

  listEvents(changeRequestId: string): ChangeEvent[] {
    return this.db
      .prepare(
        `
          SELECT
            id,
            change_request_id AS changeRequestId,
            action,
            actor,
            detail,
            created_at AS createdAt
          FROM change_events
          WHERE change_request_id = ?
          ORDER BY created_at DESC
        `,
      )
      .all(changeRequestId) as ChangeEvent[];
  }

  createRequest(input: {
    title: string;
    summary: string;
    owner: string;
    riskScore: number;
    maintenanceWindowId: string | null;
    actor: string | null;
  }): ChangeRequest {
    const now = new Date().toISOString();
    const request: ChangeRequest = {
      id: `change_req_${randomUUID()}`,
      title: input.title,
      summary: input.summary,
      owner: input.owner,
      riskScore: Math.max(0, Math.min(Math.floor(input.riskScore), 100)),
      status: "draft",
      maintenanceWindowId: input.maintenanceWindowId,
      createdAt: now,
      updatedAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO change_requests (
            id,
            title,
            summary,
            owner,
            risk_score,
            status,
            maintenance_window_id,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        request.id,
        request.title,
        request.summary,
        request.owner,
        request.riskScore,
        request.status,
        request.maintenanceWindowId,
        request.createdAt,
        request.updatedAt,
      );

    this.createEvent({
      changeRequestId: request.id,
      action: "change.request.created",
      actor: input.actor,
      detail: `risk=${request.riskScore}`,
    });

    return request;
  }

  getRequest(id: string): ChangeRequest | null {
    return (
      (this.db
        .prepare(
          `
            SELECT
              id,
              title,
              summary,
              owner,
              risk_score AS riskScore,
              status,
              maintenance_window_id AS maintenanceWindowId,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM change_requests
            WHERE id = ?
          `,
        )
        .get(id) as ChangeRequest | undefined) ?? null
    );
  }

  submitRequest(id: string, actor: string | null): ChangeRequest | null {
    const current = this.getRequest(id);
    if (!current || current.status !== "draft") {
      return null;
    }
    const updatedAt = new Date().toISOString();
    this.db
      .prepare("UPDATE change_requests SET status = 'submitted', updated_at = ? WHERE id = ?")
      .run(updatedAt, id);
    this.createEvent({
      changeRequestId: id,
      action: "change.request.submitted",
      actor,
      detail: null,
    });
    return this.getRequest(id);
  }

  deployRequest(id: string, actor: string | null): ChangeRequest | null {
    const current = this.getRequest(id);
    if (!current || (current.status !== "submitted" && current.status !== "approved")) {
      return null;
    }
    const updatedAt = new Date().toISOString();
    if (current.status === "submitted") {
      this.db
        .prepare("UPDATE change_requests SET status = 'approved', updated_at = ? WHERE id = ?")
        .run(updatedAt, id);
      this.createEvent({
        changeRequestId: id,
        action: "change.request.approved",
        actor,
        detail: "Auto-approved during deploy action",
      });
    }

    this.db
      .prepare("UPDATE change_requests SET status = 'deployed', updated_at = ? WHERE id = ?")
      .run(new Date().toISOString(), id);
    this.createEvent({
      changeRequestId: id,
      action: "change.request.deployed",
      actor,
      detail: null,
    });
    return this.getRequest(id);
  }
}

const storesByPath = new Map<string, ChangeManagementStore>();

const getStore = (sqlitePath: string): ChangeManagementStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new ChangeManagementStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const asStatus = (value: unknown): ChangeStatus | undefined => {
  return value === "draft" ||
    value === "submitted" ||
    value === "approved" ||
    value === "deployed" ||
    value === "rejected"
    ? value
    : undefined;
};

const asActor = (req: unknown): string | null => {
  const authUser = (req as { authUser?: { email?: string } }).authUser;
  return typeof authUser?.email === "string" ? authUser.email : null;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/requests", context.guards.permission("changes:list"), (req, res) => {
    const status = asStatus(req.query.status);
    const requests = store.listRequests(status);
    const data = requests.map((request) => ({
      ...request,
      events: store.listEvents(request.id),
    }));
    res.json({ data });
  });

  router.get("/windows", context.guards.permission("changes:list"), (_req, res) => {
    res.json({ data: store.listWindows() });
  });

  router.post("/requests", context.guards.permission("changes:create"), (req, res) => {
    const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
    const summary = typeof req.body?.summary === "string" ? req.body.summary.trim() : "";
    const owner = typeof req.body?.owner === "string" ? req.body.owner.trim() : "";
    const riskScore = Number.isFinite(Number(req.body?.riskScore)) ? Number(req.body.riskScore) : 50;
    const maintenanceWindowId =
      typeof req.body?.maintenanceWindowId === "string" && req.body.maintenanceWindowId.trim()
        ? req.body.maintenanceWindowId.trim()
        : null;

    if (!title || !summary || !owner) {
      res.status(400).json({ ok: false, error: "title, summary, and owner are required" });
      return;
    }

    const created = store.createRequest({
      title,
      summary,
      owner,
      riskScore,
      maintenanceWindowId,
      actor: asActor(req),
    });
    res.status(201).json({ ok: true, data: created });
  });

  router.post("/requests/:id/submit", context.guards.permission("changes:submit"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Change request id is required" });
      return;
    }
    const submitted = store.submitRequest(id, asActor(req));
    if (!submitted) {
      res.status(409).json({ ok: false, error: "Change request must be in draft state to submit" });
      return;
    }
    res.json({ ok: true, data: submitted });
  });

  router.post("/requests/:id/deploy", context.guards.permission("changes:deploy"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Change request id is required" });
      return;
    }
    const deployed = store.deployRequest(id, asActor(req));
    if (!deployed) {
      res
        .status(409)
        .json({ ok: false, error: "Change request must be in submitted or approved state to deploy" });
      return;
    }
    res.json({ ok: true, data: deployed });
  });

  return router;
};

export const changeManagementApiPlugin: ApiPluginDefinition = {
  id: "change-management",
  mountPath: "/plugin/change-management",
  register: (app, context) => {
    app.use("/plugin/change-management", buildRouter(context));
  },
};
