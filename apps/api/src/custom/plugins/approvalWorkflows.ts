import { Router } from "express";
import { DatabaseSync } from "node:sqlite";
import { InputValidator } from "../../middleware/inputValidation";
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

interface ApprovalWorkflow {
  id: string;
  name: string;
  description: string;
  status: "active" | "inactive" | "archived";
  approvers: string[];
  conditions: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

interface ApprovalRequest {
  id: string;
  workflowId: string;
  resourceType: string;
  resourceId: string;
  action: string;
  requesterId: string;
  status: "pending" | "approved" | "rejected" | "cancelled";
  metadata: Record<string, any>;
  createdAt: string;
  updatedAt: string;
  approvedAt: string | null;
  rejectedAt: string | null;
}

interface ApprovalDecision {
  id: string;
  requestId: string;
  approverId: string;
  decision: "approve" | "reject";
  comments: string | null;
  createdAt: string;
}

interface ApprovalNotification {
  id: string;
  requestId: string;
  approverId: string;
  notificationType: "request" | "reminder" | "status_change";
  sentAt: string;
  deliveredAt: string | null;
  readAt: string | null;
}

interface ApprovalPolicyHookDescriptor {
  enabled: boolean;
  evaluateEndpoint: string;
  targetPluginRoute: string;
  defaultOutcome: "require_approval";
  supportedResources: string[];
  supportedActions: string[];
}

const buildPolicyHookDescriptor = (): ApprovalPolicyHookDescriptor => ({
  enabled: true,
  evaluateEndpoint: "/plugin/policy-engine/evaluate",
  targetPluginRoute: "/plugins/policy-engine",
  defaultOutcome: "require_approval",
  supportedResources: [
    "config",
    "workflow_dispatch",
    "integration",
    "change_request",
  ],
  supportedActions: ["create", "update", "deploy", "dispatch", "run"],
});

class ApprovalWorkflowsService {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS approval_workflows (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL,
        approvers TEXT NOT NULL,
        conditions TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_approval_workflows_status_created
        ON approval_workflows(status, created_at DESC);

      CREATE TABLE IF NOT EXISTS approval_requests (
        id TEXT PRIMARY KEY,
        workflow_id TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        action TEXT NOT NULL,
        requester_id TEXT NOT NULL,
        status TEXT NOT NULL,
        metadata TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        approved_at TEXT,
        rejected_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_approval_requests_status_created
        ON approval_requests(status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_approval_requests_workflow
        ON approval_requests(workflow_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS approval_decisions (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        approver_id TEXT NOT NULL,
        decision TEXT NOT NULL,
        comments TEXT,
        created_at TEXT NOT NULL
      );
      CREATE UNIQUE INDEX IF NOT EXISTS idx_approval_decisions_unique
        ON approval_decisions(request_id, approver_id);
      CREATE INDEX IF NOT EXISTS idx_approval_decisions_request_created
        ON approval_decisions(request_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS approval_notifications (
        id TEXT PRIMARY KEY,
        request_id TEXT NOT NULL,
        approver_id TEXT NOT NULL,
        notification_type TEXT NOT NULL,
        sent_at TEXT NOT NULL,
        delivered_at TEXT,
        read_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_approval_notifications_approver_sent
        ON approval_notifications(approver_id, sent_at DESC);
    `);
  }

  async createWorkflow(
    name: string,
    description: string,
    approvers: string[],
    conditions: Record<string, any>,
  ): Promise<ApprovalWorkflow> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const workflow: ApprovalWorkflow = {
      id,
      name: name.trim(),
      description: description.trim(),
      status: "active",
      approvers,
      conditions,
      createdAt: now,
      updatedAt: now,
    };

    this.db.prepare(`
      INSERT INTO approval_workflows (id, name, description, status, approvers, conditions, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      workflow.id,
      workflow.name,
      workflow.description,
      workflow.status,
      JSON.stringify(workflow.approvers),
      JSON.stringify(workflow.conditions),
      workflow.createdAt,
      workflow.updatedAt,
    );

    return workflow;
  }

  async getWorkflow(id: string): Promise<ApprovalWorkflow | null> {
    const row = this.db
      .prepare("SELECT * FROM approval_workflows WHERE id = ?")
      .get(id) as any | undefined;

    if (!row) return null;

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      status: row.status as ApprovalWorkflow["status"],
      approvers: JSON.parse(row.approvers),
      conditions: JSON.parse(row.conditions),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listWorkflows(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      status?: string[];
    },
  ): Promise<{ workflows: ApprovalWorkflow[]; total: number }> {
    let query = `
      SELECT w.*, COUNT(*) OVER() as total_count
      FROM approval_workflows w
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.status && filters.status.length > 0) {
      query += ` AND w.status IN (${filters.status.map(() => "?").join(",")})`;
      params.push(...filters.status);
    }

    query += " ORDER BY w.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { workflows: [], total: 0 };
    }

    const total = rows[0].total_count;
    const workflows = rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      status: row.status as ApprovalWorkflow["status"],
      approvers: JSON.parse(row.approvers),
      conditions: JSON.parse(row.conditions),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return { workflows, total };
  }

  async updateWorkflow(
    id: string,
    updates: Partial<Pick<ApprovalWorkflow, "name" | "description" | "status" | "approvers" | "conditions">>,
  ): Promise<ApprovalWorkflow | null> {
    const workflow = await this.getWorkflow(id);
    if (!workflow) {
      return null;
    }

    const now = new Date().toISOString();
    const updateFields: string[] = [];
    const params: any[] = [];

    if (updates.name !== undefined) {
      updateFields.push("name = ?");
      params.push(updates.name.trim());
    }

    if (updates.description !== undefined) {
      updateFields.push("description = ?");
      params.push(updates.description.trim());
    }

    if (updates.status !== undefined && updates.status !== workflow.status) {
      updateFields.push("status = ?");
      params.push(updates.status);
    }

    if (updates.approvers !== undefined) {
      updateFields.push("approvers = ?");
      params.push(JSON.stringify(updates.approvers));
    }

    if (updates.conditions !== undefined) {
      updateFields.push("conditions = ?");
      params.push(JSON.stringify(updates.conditions));
    }

    if (updateFields.length === 0) {
      return workflow;
    }

    updateFields.push("updated_at = ?");
    params.push(now);

    this.db.prepare(`
      UPDATE approval_workflows
      SET ${updateFields.join(", ")}
      WHERE id = ?
    `).run(...params, id);

    return await this.getWorkflow(id);
  }

  async createRequest(
    workflowId: string,
    resourceType: string,
    resourceId: string,
    action: string,
    requesterId: string,
    metadata: Record<string, any>,
  ): Promise<ApprovalRequest> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const request: ApprovalRequest = {
      id,
      workflowId,
      resourceType,
      resourceId,
      action,
      requesterId,
      status: "pending",
      metadata,
      createdAt: now,
      updatedAt: now,
      approvedAt: null,
      rejectedAt: null,
    };

    this.db.prepare(`
      INSERT INTO approval_requests (id, workflow_id, resource_type, resource_id, action, requester_id, status, metadata, created_at, updated_at, approved_at, rejected_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      request.id,
      request.workflowId,
      request.resourceType,
      request.resourceId,
      request.action,
      request.requesterId,
      request.status,
      JSON.stringify(request.metadata),
      request.createdAt,
      request.updatedAt,
      request.approvedAt,
      request.rejectedAt,
    );

    // Create notifications for all approvers
    const workflow = await this.getWorkflow(workflowId);
    if (workflow) {
      for (const approverId of workflow.approvers) {
        await this.createNotification(request.id, approverId, "request");
      }
    }

    return request;
  }

  async getRequest(id: string): Promise<ApprovalRequest | null> {
    const row = this.db
      .prepare("SELECT * FROM approval_requests WHERE id = ?")
      .get(id) as any | undefined;

    if (!row) return null;

    return {
      id: row.id,
      workflowId: row.workflow_id,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      action: row.action,
      requesterId: row.requester_id,
      status: row.status as ApprovalRequest["status"],
      metadata: JSON.parse(row.metadata),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      approvedAt: row.approved_at,
      rejectedAt: row.rejected_at,
    };
  }

  async listRequests(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      status?: string[];
      workflowId?: string;
      requesterId?: string;
      approverId?: string;
    },
  ): Promise<{ requests: ApprovalRequest[]; total: number }> {
    let query = `
      SELECT r.*, COUNT(*) OVER() as total_count
      FROM approval_requests r
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.status && filters.status.length > 0) {
      query += ` AND r.status IN (${filters.status.map(() => "?").join(",")})`;
      params.push(...filters.status);
    }

    if (filters?.workflowId) {
      query += " AND r.workflow_id = ?";
      params.push(filters.workflowId);
    }

    if (filters?.requesterId) {
      query += " AND r.requester_id = ?";
      params.push(filters.requesterId);
    }

    if (filters?.approverId) {
      query += ` AND r.id IN (
        SELECT DISTINCT request_id FROM approval_decisions WHERE approver_id = ?
      )`;
      params.push(filters.approverId);
    }

    query += " ORDER BY r.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { requests: [], total: 0 };
    }

    const total = rows[0].total_count;
    const requests = rows.map(row => ({
      id: row.id,
      workflowId: row.workflow_id,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      action: row.action,
      requesterId: row.requester_id,
      status: row.status as ApprovalRequest["status"],
      metadata: JSON.parse(row.metadata),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      approvedAt: row.approved_at,
      rejectedAt: row.rejected_at,
    }));

    return { requests, total };
  }

  async makeDecision(
    requestId: string,
    approverId: string,
    decision: "approve" | "reject",
    comments?: string,
  ): Promise<{ request: ApprovalRequest | null; error?: "not_found" | "not_pending" | "already_decided" }> {
    const request = await this.getRequest(requestId);
    if (!request) {
      return { request: null, error: "not_found" };
    }

    if (request.status !== "pending") {
      return { request: null, error: "not_pending" };
    }

    const existingDecision = this.db
      .prepare(
        `
          SELECT id
          FROM approval_decisions
          WHERE request_id = ? AND approver_id = ?
          LIMIT 1
        `,
      )
      .get(requestId, approverId) as { id: string } | undefined;
    if (existingDecision) {
      return { request: null, error: "already_decided" };
    }

    const now = new Date().toISOString();

    // Record the decision
    this.db.prepare(`
      INSERT INTO approval_decisions (id, request_id, approver_id, decision, comments, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(generateUUID(), requestId, approverId, decision, comments || null, now);

    // Update request status if all approvals are complete
    const workflow = await this.getWorkflow(request.workflowId);
    if (workflow) {
      const decisions = await this.getDecisions(requestId);
      const approversSet = new Set(workflow.approvers);
      const decisionsMap = new Map(decisions.map(d => [d.approverId, d.decision]));

      let newStatus: ApprovalRequest["status"] = request.status;
      let approvedAt = request.approvedAt;
      let rejectedAt = request.rejectedAt;

      // Check if all approvers have made decisions
      const allDecisionsMade = approversSet.size > 0 && 
        Array.from(approversSet).every(approverId => decisionsMap.has(approverId));

      if (allDecisionsMade) {
        const hasRejections = Array.from(decisionsMap.values()).includes("reject");
        
        if (hasRejections) {
          newStatus = "rejected";
          rejectedAt = now;
        } else {
          newStatus = "approved";
          approvedAt = now;
        }
      }

      // Update request
      this.db.prepare(`
        UPDATE approval_requests
        SET status = ?, updated_at = ?, approved_at = ?, rejected_at = ?
        WHERE id = ?
      `).run(newStatus, now, approvedAt, rejectedAt, requestId);

      // Create status change notifications
      for (const approverId of workflow.approvers) {
        await this.createNotification(requestId, approverId, "status_change");
      }
    }

    return { request: await this.getRequest(requestId) };
  }

  async getDecisions(requestId: string): Promise<ApprovalDecision[]> {
    const rows = this.db
      .prepare(`
        SELECT * FROM approval_decisions
        WHERE request_id = ?
        ORDER BY created_at DESC
      `)
      .all(requestId) as any[];

    return rows.map(row => ({
      id: row.id,
      requestId: row.request_id,
      approverId: row.approver_id,
      decision: row.decision as ApprovalDecision["decision"],
      comments: row.comments,
      createdAt: row.created_at,
    }));
  }

  async createNotification(
    requestId: string,
    approverId: string,
    notificationType: "request" | "reminder" | "status_change",
  ): Promise<ApprovalNotification> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const notification: ApprovalNotification = {
      id,
      requestId,
      approverId,
      notificationType,
      sentAt: now,
      deliveredAt: null,
      readAt: null,
    };

    this.db.prepare(`
      INSERT INTO approval_notifications (id, request_id, approver_id, notification_type, sent_at, delivered_at, read_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      notification.id,
      notification.requestId,
      notification.approverId,
      notification.notificationType,
      notification.sentAt,
      notification.deliveredAt,
      notification.readAt,
    );

    return notification;
  }

  async getNotifications(approverId: string, limit: number = 50, offset: number = 0): Promise<ApprovalNotification[]> {
    const rows = this.db
      .prepare(`
        SELECT * FROM approval_notifications
        WHERE approver_id = ?
        ORDER BY sent_at DESC
        LIMIT ? OFFSET ?
      `)
      .all(approverId, limit, offset) as any[];

    return rows.map(row => ({
      id: row.id,
      requestId: row.request_id,
      approverId: row.approver_id,
      notificationType: row.notification_type as ApprovalNotification["notificationType"],
      sentAt: row.sent_at,
      deliveredAt: row.delivered_at,
      readAt: row.read_at,
    }));
  }
}

const buildApprovalWorkflowsRouter = (context: ApiPluginContext) => {
  const router = Router();
  const approvalService = new ApprovalWorkflowsService(context.sqlitePath);

  // Cache middleware for read operations
  const approvalCacheMiddleware = createCacheMiddleware({
    ttl: 300000, // 5 minutes
    condition: (req) => req.method === "GET",
  });

  // Create workflow
  router.post(
    "/workflows",
    InputValidator.createMiddleware({
      body: {
        name: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 200,
        },
        description: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 1000,
        },
        approvers: {
          type: "array",
          required: true,
          items: {
            type: "string",
            minLength: 1,
            maxLength: 100,
          },
          maxLength: 20,
        },
        conditions: {
          type: "object",
          required: true,
        },
      },
    }),
    context.guards.permission("approvals:create"),
    async (req: any, res) => {
      const { name, description, approvers, conditions } = req.body;
      const workflow = await approvalService.createWorkflow(name, description, approvers, conditions);
      res.status(201).json({ ok: true, data: workflow });
    },
  );

  // List workflows
  router.get(
    "/workflows",
    approvalCacheMiddleware,
    context.guards.permission("approvals:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.status) {
        const statusValue = req.query.status;
        if (typeof statusValue === "string") {
          filters.status = [statusValue];
        } else if (Array.isArray(statusValue)) {
          filters.status = statusValue;
        }
      }

      const result = await approvalService.listWorkflows(limit, offset, filters);
      const { workflows, total } = result;
      res.json({
        ok: true,
        data: workflows,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Get workflow by ID
  router.get(
    "/workflows/:id",
    approvalCacheMiddleware,
    context.guards.permission("approvals:read"),
    async (req: any, res) => {
      const workflow = await approvalService.getWorkflow(req.params.id);
      if (!workflow) {
        return res.status(404).json({ ok: false, error: "Workflow not found" });
      }
      res.json({ ok: true, data: workflow });
    },
  );

  // Update workflow
  router.put(
    "/workflows/:id",
    InputValidator.createMiddleware({
      params: {
        id: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
      },
      body: {
        name: {
          type: "string",
          minLength: 1,
          maxLength: 200,
        },
        description: {
          type: "string",
          minLength: 1,
          maxLength: 1000,
        },
        status: {
          type: "string",
          enum: ["active", "inactive", "archived"],
        },
        approvers: {
          type: "array",
          items: {
            type: "string",
            minLength: 1,
            maxLength: 100,
          },
          maxLength: 20,
        },
        conditions: {
          type: "object",
        },
      },
    }),
    context.guards.permission("approvals:update"),
    async (req: any, res) => {
      const workflow = await approvalService.updateWorkflow(req.params.id, req.body);
      if (!workflow) {
        return res.status(404).json({ ok: false, error: "Workflow not found" });
      }
      res.json({ ok: true, data: workflow });
    },
  );

  // Create approval request
  router.post(
    "/requests",
    InputValidator.createMiddleware({
      body: {
        workflowId: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        resourceType: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        resourceId: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        action: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        metadata: {
          type: "object",
          required: true,
        },
      },
    }),
    context.guards.permission("approvals:request"),
    async (req: any, res) => {
      const user = req.authUser as AppUser;
      const { workflowId, resourceType, resourceId, action, metadata } = req.body;
      const request = await approvalService.createRequest(
        workflowId,
        resourceType,
        resourceId,
        action,
        user.id,
        metadata,
      );
      res.status(201).json({ ok: true, data: request });
    },
  );

  // List requests
  router.get(
    "/requests",
    approvalCacheMiddleware,
    context.guards.permission("approvals:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.status) {
        const statusValue = req.query.status;
        if (typeof statusValue === "string") {
          filters.status = [statusValue];
        } else if (Array.isArray(statusValue)) {
          filters.status = statusValue;
        }
      }
      if (req.query.workflowId) {
        filters.workflowId = String(req.query.workflowId);
      }
      if (req.query.requesterId) {
        filters.requesterId = String(req.query.requesterId);
      }
      if (req.query.approverId) {
        filters.approverId = String(req.query.approverId);
      }

      const result = await approvalService.listRequests(limit, offset, filters);
      const { requests, total } = result;
      res.json({
        ok: true,
        data: requests,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Get request by ID
  router.get(
    "/requests/:id",
    approvalCacheMiddleware,
    context.guards.permission("approvals:read"),
    async (req: any, res) => {
      const request = await approvalService.getRequest(req.params.id);
      if (!request) {
        return res.status(404).json({ ok: false, error: "Request not found" });
      }
      res.json({ ok: true, data: request });
    },
  );

  // Make approval decision
  router.post(
    "/requests/:id/decision",
    InputValidator.createMiddleware({
      params: {
        id: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
      },
      body: {
        decision: {
          type: "string",
          required: true,
          enum: ["approve", "reject"],
        },
        comments: {
          type: "string",
          maxLength: 1000,
        },
      },
    }),
    context.guards.permission("approvals:decide"),
    async (req: any, res) => {
      const user = req.authUser as AppUser;
      const { decision, comments } = req.body;
      const result = await approvalService.makeDecision(req.params.id, user.id, decision, comments);
      if (!result.request && result.error === "not_found") {
        return res.status(404).json({ ok: false, error: "Request not found" });
      }
      if (!result.request && result.error === "not_pending") {
        return res.status(409).json({ ok: false, error: "Request is not pending" });
      }
      if (!result.request && result.error === "already_decided") {
        return res.status(409).json({ ok: false, error: "Approver has already decided this request" });
      }
      res.json({ ok: true, data: result.request });
    },
  );

  // Get decisions for request
  router.get(
    "/requests/:id/decisions",
    approvalCacheMiddleware,
    context.guards.permission("approvals:read"),
    async (req: any, res) => {
      const decisions = await approvalService.getDecisions(req.params.id);
      res.json({ ok: true, data: decisions });
    },
  );

  // Get notifications for approver
  router.get(
    "/notifications",
    approvalCacheMiddleware,
    context.guards.permission("approvals:read"),
    async (req: any, res) => {
      const user = req.authUser as AppUser;
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);
      const notifications = await approvalService.getNotifications(user.id, limit, offset);
      res.json({ ok: true, data: notifications });
    },
  );

  // Integration point for linking Approval Workflows to Policy Engine evaluation.
  router.get(
    "/policy-hook",
    approvalCacheMiddleware,
    context.guards.permission("approvals:read"),
    (_req: any, res) => {
      res.json({ ok: true, data: buildPolicyHookDescriptor() });
    },
  );

  return router;
};

export const approvalWorkflowsApiPlugin: ApiPluginDefinition = {
  id: "approval-workflows",
  mountPath: "/plugin/approval-workflows",
  register: (app, context) => {
    app.use("/plugin/approval-workflows", buildApprovalWorkflowsRouter(context));
  },
};
