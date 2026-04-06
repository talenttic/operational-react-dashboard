import { Router } from "express";
import { DatabaseSync } from "node:sqlite";
import { InputValidator, commonRules } from "../../middleware/inputValidation";
import { createCacheMiddleware } from "../../middleware/caching";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";
import type { AppUser } from "@shared";

// Simple UUID generator for Node.js
const generateUUID = (): string => {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === "x" ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
};

interface Incident {
  id: string;
  title: string;
  description: string;
  severity: "critical" | "high" | "medium" | "low";
  status: "open" | "investigating" | "resolved" | "closed";
  assigneeId: string | null;
  slaDueAt: string | null;
  reporterId: string;
  createdAt: string;
  updatedAt: string;
  resolvedAt: string | null;
}

interface IncidentComment {
  id: string;
  incidentId: string;
  userId: string;
  content: string;
  createdAt: string;
}

interface IncidentAssignment {
  id: string;
  incidentId: string;
  assigneeId: string;
  assignedById: string;
  assignedAt: string;
  unassignedAt: string | null;
  reason: string | null;
}

interface IncidentStatusChange {
  id: string;
  incidentId: string;
  oldStatus: string;
  newStatus: string;
  changedById: string;
  changedAt: string;
  reason: string | null;
}

const mapIncidentRow = (row: any): Incident => ({
  id: row.id,
  title: row.title,
  description: row.description,
  severity: row.severity,
  status: row.status,
  assigneeId: row.assignee_id,
  slaDueAt: row.sla_due_at,
  reporterId: row.reporter_id,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  resolvedAt: row.resolved_at,
});

class IncidentManagementService {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.initializeSchema();
  }

  private initializeSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS incidents (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL,
        assignee_id TEXT,
        sla_due_at TEXT,
        reporter_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        resolved_at TEXT
      );

      CREATE TABLE IF NOT EXISTS incident_events (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        actor_id TEXT,
        detail TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS incident_comments (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS incident_assignments (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        assignee_id TEXT NOT NULL,
        assigned_by_id TEXT NOT NULL,
        assigned_at TEXT NOT NULL,
        unassigned_at TEXT,
        reason TEXT
      );

      CREATE TABLE IF NOT EXISTS incident_status_changes (
        id TEXT PRIMARY KEY,
        incident_id TEXT NOT NULL,
        old_status TEXT NOT NULL,
        new_status TEXT NOT NULL,
        changed_by_id TEXT NOT NULL,
        changed_at TEXT NOT NULL,
        reason TEXT
      );
    `);

    try {
      this.db.exec("ALTER TABLE incidents ADD COLUMN sla_due_at TEXT");
    } catch {
      // Column exists on upgraded databases.
    }
  }

  private addEvent(
    incidentId: string,
    eventType: string,
    actorId: string | null,
    detail: string | null,
  ) {
    this.db
      .prepare(
        `
          INSERT INTO incident_events (id, incident_id, event_type, actor_id, detail, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(generateUUID(), incidentId, eventType, actorId, detail, new Date().toISOString());
  }

  createIncident(
    title: string,
    description: string,
    severity: Incident["severity"],
    ownerId: string,
    slaDueAt: string | null,
    reporterId: string,
  ): Incident {
    const id = generateUUID();
    const now = new Date().toISOString();

    const incident: Incident = {
      id,
      title: title.trim(),
      description: description.trim(),
      severity,
      status: "open",
      assigneeId: ownerId,
      slaDueAt,
      reporterId,
      createdAt: now,
      updatedAt: now,
      resolvedAt: null,
    };

    this.db.prepare(`
      INSERT INTO incidents (id, title, description, severity, status, assignee_id, sla_due_at, reporter_id, created_at, updated_at, resolved_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      incident.id,
      incident.title,
      incident.description,
      incident.severity,
      incident.status,
      incident.assigneeId,
      incident.slaDueAt,
      incident.reporterId,
      incident.createdAt,
      incident.updatedAt,
      incident.resolvedAt,
    );

    this.addEvent(incident.id, "incident.created", reporterId, `severity=${incident.severity}`);

    return incident;
  }

  getIncident(id: string): Incident | null {
    const row = this.db
      .prepare("SELECT * FROM incidents WHERE id = ?")
      .get(id) as any | undefined;

    return row ? mapIncidentRow(row) : null;
  }

  listIncidents(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      status?: string[];
      severity?: string[];
      assigneeId?: string;
      reporterId?: string;
      overdue?: boolean;
    },
  ): { incidents: Incident[]; total: number } {
    let query = `
      SELECT i.*, COUNT(*) OVER() as total_count
      FROM incidents i
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.status && filters.status.length > 0) {
      query += ` AND i.status IN (${filters.status.map(() => "?").join(",")})`;
      params.push(...filters.status);
    }

    if (filters?.severity && filters.severity.length > 0) {
      query += ` AND i.severity IN (${filters.severity.map(() => "?").join(",")})`;
      params.push(...filters.severity);
    }

    if (filters?.assigneeId) {
      query += " AND i.assignee_id = ?";
      params.push(filters.assigneeId);
    }

    if (filters?.reporterId) {
      query += " AND i.reporter_id = ?";
      params.push(filters.reporterId);
    }

    if (filters?.overdue) {
      query += " AND i.sla_due_at IS NOT NULL AND i.sla_due_at < ? AND i.status NOT IN ('resolved', 'closed')";
      params.push(new Date().toISOString());
    }

    query += " ORDER BY i.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { incidents: [], total: 0 };
    }

    const total = rows[0].total_count;
    const incidents = rows.map((row) => mapIncidentRow(row));

    return { incidents, total };
  }

  updateIncident(
    id: string,
    updates: Partial<Pick<Incident, "title" | "description" | "severity" | "status" | "slaDueAt">>,
    updatedById: string,
  ): Incident | null {
    const incident = this.getIncident(id);
    if (!incident) {
      return null;
    }

    const now = new Date().toISOString();
    const updateFields: string[] = [];
    const params: any[] = [];

    if (updates.title !== undefined) {
      updateFields.push("title = ?");
      params.push(updates.title.trim());
    }

    if (updates.description !== undefined) {
      updateFields.push("description = ?");
      params.push(updates.description.trim());
    }

    if (updates.severity !== undefined) {
      updateFields.push("severity = ?");
      params.push(updates.severity);
    }

    if (updates.slaDueAt !== undefined) {
      updateFields.push("sla_due_at = ?");
      params.push(updates.slaDueAt);
    }

    if (updates.status !== undefined && updates.status !== incident.status) {
      // Record status change
      this.db.prepare(`
        INSERT INTO incident_status_changes (id, incident_id, old_status, new_status, changed_by_id, changed_at, reason)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        generateUUID(),
        id,
        incident.status,
        updates.status,
        updatedById,
        now,
        "Status updated via API"
      );

      updateFields.push("status = ?");
      params.push(updates.status);

      if (updates.status === "resolved" && !incident.resolvedAt) {
        updateFields.push("resolved_at = ?");
        params.push(now);
      } else if (updates.status !== "resolved" && incident.resolvedAt) {
        updateFields.push("resolved_at = ?");
        params.push(null);
      }

      this.addEvent(id, "incident.status.changed", updatedById, `${incident.status} -> ${updates.status}`);
    }

    if (updateFields.length === 0) {
      return incident;
    }

    updateFields.push("updated_at = ?");
    params.push(now);

    this.db.prepare(`
      UPDATE incidents
      SET ${updateFields.join(", ")}
      WHERE id = ?
    `).run(...params, id);

    this.addEvent(id, "incident.updated", updatedById, null);

    return this.getIncident(id);
  }

  assignIncident(
    incidentId: string,
    assigneeId: string,
    assignedById: string,
    reason?: string,
  ): Incident | null {
    const incident = this.getIncident(incidentId);
    if (!incident) {
      return null;
    }

    const now = new Date().toISOString();

    // Record assignment
    this.db.prepare(`
      INSERT INTO incident_assignments (id, incident_id, assignee_id, assigned_by_id, assigned_at, reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(generateUUID(), incidentId, assigneeId, assignedById, now, reason || "Assigned via API");

    // Update incident
    this.db.prepare(`
      UPDATE incidents
      SET assignee_id = ?, updated_at = ?
      WHERE id = ?
    `).run(assigneeId, now, incidentId);

    this.addEvent(incidentId, "incident.assigned", assignedById, assigneeId);

    return this.getIncident(incidentId);
  }

  unassignIncident(
    incidentId: string,
    unassignedById: string,
    reason?: string,
  ): Incident | null {
    const incident = this.getIncident(incidentId);
    if (!incident || !incident.assigneeId) {
      return incident;
    }

    const now = new Date().toISOString();

    // Update assignment record
    this.db.prepare(`
      UPDATE incident_assignments
      SET unassigned_at = ?, reason = ?
      WHERE incident_id = ? AND assignee_id = ? AND unassigned_at IS NULL
    `).run(now, reason || "Unassigned via API", incidentId, incident.assigneeId);

    // Update incident
    this.db.prepare(`
      UPDATE incidents
      SET assignee_id = NULL, updated_at = ?
      WHERE id = ?
    `).run(now, incidentId);

    this.addEvent(incidentId, "incident.unassigned", unassignedById, reason ?? null);

    return this.getIncident(incidentId);
  }

  addComment(
    incidentId: string,
    userId: string,
    content: string,
  ): IncidentComment {
    const id = generateUUID();
    const now = new Date().toISOString();

    const comment: IncidentComment = {
      id,
      incidentId,
      userId,
      content: content.trim(),
      createdAt: now,
    };

    this.db.prepare(`
      INSERT INTO incident_comments (id, incident_id, user_id, content, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(comment.id, comment.incidentId, comment.userId, comment.content, comment.createdAt);

    this.addEvent(incidentId, "incident.comment.added", userId, content.trim().slice(0, 200));

    return comment;
  }

  resolveIncident(
    incidentId: string,
    resolvedById: string,
    resolutionSummary?: string,
  ): Incident | null {
    const incident = this.getIncident(incidentId);
    if (!incident) {
      return null;
    }
    if (incident.status === "resolved" || incident.status === "closed") {
      return incident;
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO incident_status_changes (id, incident_id, old_status, new_status, changed_by_id, changed_at, reason)
          VALUES (?, ?, ?, 'resolved', ?, ?, ?)
        `,
      )
      .run(generateUUID(), incidentId, incident.status, resolvedById, now, resolutionSummary ?? "Resolved via API");

    this.db
      .prepare("UPDATE incidents SET status = 'resolved', resolved_at = ?, updated_at = ? WHERE id = ?")
      .run(now, now, incidentId);

    this.addEvent(incidentId, "incident.resolved", resolvedById, resolutionSummary ?? null);
    return this.getIncident(incidentId);
  }

  getComments(incidentId: string, limit: number = 50, offset: number = 0): IncidentComment[] {
    const rows = this.db
      .prepare(`
        SELECT * FROM incident_comments
        WHERE incident_id = ?
        ORDER BY created_at DESC
        LIMIT ? OFFSET ?
      `)
      .all(incidentId, limit, offset) as any[];
    
    return rows.map(row => ({
      id: row.id,
      incidentId: row.incident_id,
      userId: row.user_id,
      content: row.content,
      createdAt: row.created_at,
    }));
  }

  getAssignments(incidentId: string): IncidentAssignment[] {
    const rows = this.db
      .prepare(`
        SELECT * FROM incident_assignments
        WHERE incident_id = ?
        ORDER BY assigned_at DESC
      `)
      .all(incidentId) as any[];
    
    return rows.map(row => ({
      id: row.id,
      incidentId: row.incident_id,
      assigneeId: row.assignee_id,
      assignedById: row.assigned_by_id,
      assignedAt: row.assigned_at,
      unassignedAt: row.unassigned_at,
      reason: row.reason,
    }));
  }

  getStatusChanges(incidentId: string): IncidentStatusChange[] {
    const rows = this.db
      .prepare(`
        SELECT * FROM incident_status_changes
        WHERE incident_id = ?
        ORDER BY changed_at DESC
      `)
      .all(incidentId) as any[];
    
    return rows.map(row => ({
      id: row.id,
      incidentId: row.incident_id,
      oldStatus: row.old_status,
      newStatus: row.new_status,
      changedById: row.changed_by_id,
      changedAt: row.changed_at,
      reason: row.reason,
    }));
  }
}

const buildIncidentManagementRouter = (context: ApiPluginContext) => {
  const router = Router();
  const incidentService = new IncidentManagementService(context.sqlitePath);

  // Cache middleware for read operations
  const incidentCacheMiddleware = createCacheMiddleware({
    ttl: 300000, // 5 minutes
    condition: (req) => req.method === "GET",
  });

  // Create incident
  router.post(
    "/incidents",
    InputValidator.createMiddleware({
      body: {
        title: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 200,
        },
        description: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 2000,
        },
        severity: {
          type: "string",
          required: true,
          enum: ["critical", "high", "medium", "low"],
        },
        owner: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        slaDueAt: {
          type: "string",
        },
      },
    }),
    context.guards.permission("incidents:create"),
    (req: any, res) => {
      const user = req.authUser as AppUser;
      const { title, description, severity, owner, slaDueAt } = req.body;
      const normalizedSlaDueAt =
        typeof slaDueAt === "string" && !Number.isNaN(Date.parse(slaDueAt))
          ? new Date(slaDueAt).toISOString()
          : null;

      const incident = incidentService.createIncident(
        title,
        description,
        severity,
        String(owner).trim(),
        normalizedSlaDueAt,
        user.id,
      );
      res.status(201).json({ ok: true, data: incident });
    },
  );

  // List incidents with filtering
  router.get(
    "/incidents",
    incidentCacheMiddleware,
    context.guards.permission("incidents:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.status) {
        const statusValue = req.query.status;
        filters.status = Array.isArray(statusValue) ? statusValue : [String(statusValue)];
      }
      if (req.query.severity) {
        const severityValue = req.query.severity;
        filters.severity = Array.isArray(severityValue) ? severityValue : [String(severityValue)];
      }
      if (req.query.assigneeId) {
        filters.assigneeId = String(req.query.assigneeId);
      }
      if (req.query.reporterId) {
        filters.reporterId = String(req.query.reporterId);
      }
      if (req.query.overdue === "true" || req.query.overdue === "1") {
        filters.overdue = true;
      }

      const result = await incidentService.listIncidents(limit, offset, filters);
      const { incidents, total } = result;
      res.json({
        ok: true,
        data: incidents,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Get incident by ID
  router.get(
    "/incidents/:id",
    incidentCacheMiddleware,
    context.guards.permission("incidents:read"),
    (req: any, res) => {
      const incident = incidentService.getIncident(req.params.id);
      if (!incident) {
        return res.status(404).json({ ok: false, error: "Incident not found" });
      }
      res.json({ ok: true, data: incident });
    },
  );

  // Update incident
  router.put(
    "/incidents/:id",
    InputValidator.createMiddleware({
      params: {
        id: commonRules.id,
      },
      body: {
        title: {
          type: "string",
          minLength: 1,
          maxLength: 200,
        },
        description: {
          type: "string",
          minLength: 1,
          maxLength: 2000,
        },
        severity: {
          type: "string",
          enum: ["critical", "high", "medium", "low"],
        },
        status: {
          type: "string",
          enum: ["open", "investigating", "resolved", "closed"],
        },
        slaDueAt: {
          type: "string",
        },
      },
    }),
    context.guards.permission("incidents:update"),
    (req: any, res) => {
      const user = req.authUser as AppUser;
      const updates = { ...req.body };
      if (req.body?.slaDueAt !== undefined) {
        updates.slaDueAt =
          typeof req.body.slaDueAt === "string" && !Number.isNaN(Date.parse(req.body.slaDueAt))
            ? new Date(req.body.slaDueAt).toISOString()
            : null;
      }
      const incident = incidentService.updateIncident(req.params.id, updates, user.id);
      if (!incident) {
        return res.status(404).json({ ok: false, error: "Incident not found" });
      }
      res.json({ ok: true, data: incident });
    },
  );

  router.post(
    "/incidents/:id/resolve",
    InputValidator.createMiddleware({
      params: {
        id: commonRules.id,
      },
      body: {
        resolutionSummary: {
          type: "string",
          maxLength: 1000,
        },
      },
    }),
    context.guards.permission("incidents:resolve"),
    (req: any, res) => {
      const user = req.authUser as AppUser;
      const current = incidentService.getIncident(req.params.id);
      if (!current) {
        return res.status(404).json({ ok: false, error: "Incident not found" });
      }
      if (current.status === "resolved" || current.status === "closed") {
        return res.status(409).json({ ok: false, error: "Incident is already resolved or closed", data: current });
      }
      const incident = incidentService.resolveIncident(
        req.params.id,
        user.id,
        typeof req.body?.resolutionSummary === "string" ? req.body.resolutionSummary : undefined,
      );
      if (!incident) {
        return res.status(404).json({ ok: false, error: "Incident not found" });
      }
      res.json({ ok: true, data: incident });
    },
  );

  // Assign incident
  router.post(
    "/incidents/:id/assign",
    InputValidator.createMiddleware({
      params: {
        id: commonRules.id,
      },
      body: {
        assigneeId: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        reason: {
          type: "string",
          maxLength: 500,
        },
      },
    }),
    context.guards.permission("incidents:assign"),
    (req: any, res) => {
      const user = req.authUser as AppUser;
      const { assigneeId, reason } = req.body;
      const incident = incidentService.assignIncident(req.params.id, assigneeId, user.id, reason);
      if (!incident) {
        return res.status(404).json({ ok: false, error: "Incident not found" });
      }
      res.json({ ok: true, data: incident });
    },
  );

  // Unassign incident
  router.post(
    "/incidents/:id/unassign",
    InputValidator.createMiddleware({
      params: {
        id: commonRules.id,
      },
      body: {
        reason: {
          type: "string",
          maxLength: 500,
        },
      },
    }),
    context.guards.permission("incidents:assign"),
    (req: any, res) => {
      const user = req.authUser as AppUser;
      const { reason } = req.body;
      const incident = incidentService.unassignIncident(req.params.id, user.id, reason);
      if (!incident) {
        return res.status(404).json({ ok: false, error: "Incident not found" });
      }
      res.json({ ok: true, data: incident });
    },
  );

  // Add comment to incident
  router.post(
    "/incidents/:id/comments",
    InputValidator.createMiddleware({
      params: {
        id: commonRules.id,
      },
      body: {
        content: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 1000,
        },
      },
    }),
    context.guards.permission("incidents:comment"),
    (req: any, res) => {
      const user = req.authUser as AppUser;
      const { content } = req.body;
      const comment = incidentService.addComment(req.params.id, user.id, content);
      res.status(201).json({ ok: true, data: comment });
    },
  );

  // Get comments for incident
  router.get(
    "/incidents/:id/comments",
    incidentCacheMiddleware,
    context.guards.permission("incidents:read"),
    (req: any, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);
      const comments = incidentService.getComments(req.params.id, limit, offset);
      res.json({ ok: true, data: comments });
    },
  );

  // Get assignments for incident
  router.get(
    "/incidents/:id/assignments",
    incidentCacheMiddleware,
    context.guards.permission("incidents:read"),
    (req: any, res) => {
      const assignments = incidentService.getAssignments(req.params.id);
      res.json({ ok: true, data: assignments });
    },
  );

  // Get status changes for incident
  router.get(
    "/incidents/:id/status-changes",
    incidentCacheMiddleware,
    context.guards.permission("incidents:read"),
    (req: any, res) => {
      const statusChanges = incidentService.getStatusChanges(req.params.id);
      res.json({ ok: true, data: statusChanges });
    },
  );

  router.get("/health", (_req, res) => {
    res.json({
      module: "incident-management",
      ok: true,
      timestamp: new Date().toISOString(),
    });
  });

  return router;
};

export const incidentManagementApiPlugin: ApiPluginDefinition = {
  id: "incident-management",
  mountPath: "/plugin/incidents",
  register: (app, context) => {
    app.use("/plugin/incidents", buildIncidentManagementRouter(context));
    app.use("/plugin/incident-management", buildIncidentManagementRouter(context));
  },
};
