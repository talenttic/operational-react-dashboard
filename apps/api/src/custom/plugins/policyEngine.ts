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

interface PolicyRule {
  id: string;
  name: string;
  description: string;
  status: "active" | "inactive" | "archived";
  conditions: Record<string, any>;
  actions: string[];
  priority: number;
  createdAt: string;
  updatedAt: string;
}

interface PolicyEvaluation {
  id: string;
  ruleId: string;
  resourceType: string;
  resourceId: string;
  action: string;
  subjectId: string;
  evaluationResult: "allow" | "deny" | "audit";
  evaluationDetails: Record<string, any>;
  createdAt: string;
}

interface PolicyViolation {
  id: string;
  evaluationId: string;
  violationType: string;
  violationDetails: Record<string, any>;
  severity: "low" | "medium" | "high" | "critical";
  remediation: Record<string, any> | null;
  createdAt: string;
}

interface PolicyGate {
  id: string;
  name: string;
  description: string;
  gateType: "pre-deployment" | "post-deployment" | "runtime";
  rules: string[];
  status: "active" | "inactive" | "archived";
  createdAt: string;
  updatedAt: string;
}

interface PolicyGateEvaluation {
  id: string;
  gateId: string;
  evaluationContext: Record<string, any>;
  overallResult: "pass" | "fail" | "partial";
  evaluationDetails: Record<string, any>[];
  createdAt: string;
}

class PolicyEngineService {
  private readonly db: DatabaseSync;

  constructor(dbPath: string) {
    this.db = new DatabaseSync(dbPath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS policy_rules (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL,
        conditions TEXT NOT NULL,
        actions TEXT NOT NULL,
        priority INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_policy_rules_status_priority ON policy_rules(status, priority DESC, created_at DESC);

      CREATE TABLE IF NOT EXISTS policy_evaluations (
        id TEXT PRIMARY KEY,
        rule_id TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id TEXT NOT NULL,
        action TEXT NOT NULL,
        subject_id TEXT NOT NULL,
        evaluation_result TEXT NOT NULL,
        evaluation_details TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_policy_evaluations_rule_created ON policy_evaluations(rule_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_policy_evaluations_resource ON policy_evaluations(resource_type, resource_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS policy_violations (
        id TEXT PRIMARY KEY,
        evaluation_id TEXT NOT NULL,
        violation_type TEXT NOT NULL,
        violation_details TEXT NOT NULL,
        severity TEXT NOT NULL,
        remediation TEXT,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_policy_violations_eval_created ON policy_violations(evaluation_id, created_at DESC);

      CREATE TABLE IF NOT EXISTS policy_gates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        gate_type TEXT NOT NULL,
        rules TEXT NOT NULL,
        status TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_policy_gates_status_type ON policy_gates(status, gate_type, created_at DESC);

      CREATE TABLE IF NOT EXISTS policy_gate_evaluations (
        id TEXT PRIMARY KEY,
        gate_id TEXT NOT NULL,
        evaluation_context TEXT NOT NULL,
        overall_result TEXT NOT NULL,
        evaluation_details TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_policy_gate_evaluations_gate_created ON policy_gate_evaluations(gate_id, created_at DESC);
    `);
  }

  async createRule(
    name: string,
    description: string,
    conditions: Record<string, any>,
    actions: string[],
    priority: number,
  ): Promise<PolicyRule> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const rule: PolicyRule = {
      id,
      name: name.trim(),
      description: description.trim(),
      status: "active",
      conditions,
      actions,
      priority,
      createdAt: now,
      updatedAt: now,
    };

    this.db.prepare(`
      INSERT INTO policy_rules (id, name, description, status, conditions, actions, priority, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      rule.id,
      rule.name,
      rule.description,
      rule.status,
      JSON.stringify(rule.conditions),
      JSON.stringify(rule.actions),
      rule.priority,
      rule.createdAt,
      rule.updatedAt,
    );

    return rule;
  }

  async getRule(id: string): Promise<PolicyRule | null> {
    const row = this.db
      .prepare("SELECT * FROM policy_rules WHERE id = ?")
      .get(id) as any | undefined;

    if (!row) return null;

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      status: row.status as PolicyRule["status"],
      conditions: JSON.parse(row.conditions),
      actions: JSON.parse(row.actions),
      priority: row.priority,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listRules(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      status?: string[];
      gateType?: string;
    },
  ): Promise<{ rules: PolicyRule[]; total: number }> {
    let query = `
      SELECT r.*, COUNT(*) OVER() as total_count
      FROM policy_rules r
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.status && filters.status.length > 0) {
      query += ` AND r.status IN (${filters.status.map(() => "?").join(",")})`;
      params.push(...filters.status);
    }

    query += " ORDER BY r.priority DESC, r.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { rules: [], total: 0 };
    }

    const total = rows[0].total_count;
    const rules = rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      status: row.status as PolicyRule["status"],
      conditions: JSON.parse(row.conditions),
      actions: JSON.parse(row.actions),
      priority: row.priority,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return { rules, total };
  }

  async updateRule(
    id: string,
    updates: Partial<Pick<PolicyRule, "name" | "description" | "status" | "conditions" | "actions" | "priority">>,
  ): Promise<PolicyRule | null> {
    const rule = await this.getRule(id);
    if (!rule) {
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

    if (updates.status !== undefined && updates.status !== rule.status) {
      updateFields.push("status = ?");
      params.push(updates.status);
    }

    if (updates.conditions !== undefined) {
      updateFields.push("conditions = ?");
      params.push(JSON.stringify(updates.conditions));
    }

    if (updates.actions !== undefined) {
      updateFields.push("actions = ?");
      params.push(JSON.stringify(updates.actions));
    }

    if (updates.priority !== undefined) {
      updateFields.push("priority = ?");
      params.push(updates.priority);
    }

    if (updateFields.length === 0) {
      return rule;
    }

    updateFields.push("updated_at = ?");
    params.push(now);

    this.db.prepare(`
      UPDATE policy_rules
      SET ${updateFields.join(", ")}
      WHERE id = ?
    `).run(...params, id);

    return await this.getRule(id);
  }

  async createEvaluation(
    ruleId: string,
    resourceType: string,
    resourceId: string,
    action: string,
    subjectId: string,
    evaluationResult: "allow" | "deny" | "audit",
    evaluationDetails: Record<string, any>,
  ): Promise<PolicyEvaluation> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const evaluation: PolicyEvaluation = {
      id,
      ruleId,
      resourceType,
      resourceId,
      action,
      subjectId,
      evaluationResult,
      evaluationDetails,
      createdAt: now,
    };

    this.db.prepare(`
      INSERT INTO policy_evaluations (id, rule_id, resource_type, resource_id, action, subject_id, evaluation_result, evaluation_details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      evaluation.id,
      evaluation.ruleId,
      evaluation.resourceType,
      evaluation.resourceId,
      evaluation.action,
      evaluation.subjectId,
      evaluation.evaluationResult,
      JSON.stringify(evaluation.evaluationDetails),
      evaluation.createdAt,
    );

    return evaluation;
  }

  async listEvaluations(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      ruleId?: string;
      resourceType?: string;
      resourceId?: string;
      subjectId?: string;
      evaluationResult?: string[];
    },
  ): Promise<{ evaluations: PolicyEvaluation[]; total: number }> {
    let query = `
      SELECT e.*, COUNT(*) OVER() as total_count
      FROM policy_evaluations e
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.ruleId) {
      query += " AND e.rule_id = ?";
      params.push(filters.ruleId);
    }

    if (filters?.resourceType) {
      query += " AND e.resource_type = ?";
      params.push(filters.resourceType);
    }

    if (filters?.resourceId) {
      query += " AND e.resource_id = ?";
      params.push(filters.resourceId);
    }

    if (filters?.subjectId) {
      query += " AND e.subject_id = ?";
      params.push(filters.subjectId);
    }

    if (filters?.evaluationResult && filters.evaluationResult.length > 0) {
      query += ` AND e.evaluation_result IN (${filters.evaluationResult.map(() => "?").join(",")})`;
      params.push(...filters.evaluationResult);
    }

    query += " ORDER BY e.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { evaluations: [], total: 0 };
    }

    const total = rows[0].total_count;
    const evaluations = rows.map(row => ({
      id: row.id,
      ruleId: row.rule_id,
      resourceType: row.resource_type,
      resourceId: row.resource_id,
      action: row.action,
      subjectId: row.subject_id,
      evaluationResult: row.evaluation_result as PolicyEvaluation["evaluationResult"],
      evaluationDetails: JSON.parse(row.evaluation_details),
      createdAt: row.created_at,
    }));

    return { evaluations, total };
  }

  async createViolation(
    evaluationId: string,
    violationType: string,
    violationDetails: Record<string, any>,
    severity: "low" | "medium" | "high" | "critical",
    remediation?: Record<string, any>,
  ): Promise<PolicyViolation> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const violation: PolicyViolation = {
      id,
      evaluationId,
      violationType,
      violationDetails,
      severity,
      remediation: remediation || null,
      createdAt: now,
    };

    this.db.prepare(`
      INSERT INTO policy_violations (id, evaluation_id, violation_type, violation_details, severity, remediation, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      violation.id,
      violation.evaluationId,
      violation.violationType,
      JSON.stringify(violation.violationDetails),
      violation.severity,
      violation.remediation ? JSON.stringify(violation.remediation) : null,
      violation.createdAt,
    );

    return violation;
  }

  async listViolations(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      evaluationId?: string;
      violationType?: string;
      severity?: string[];
    },
  ): Promise<{ violations: PolicyViolation[]; total: number }> {
    let query = `
      SELECT v.*, COUNT(*) OVER() as total_count
      FROM policy_violations v
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.evaluationId) {
      query += " AND v.evaluation_id = ?";
      params.push(filters.evaluationId);
    }

    if (filters?.violationType) {
      query += " AND v.violation_type = ?";
      params.push(filters.violationType);
    }

    if (filters?.severity && filters.severity.length > 0) {
      query += ` AND v.severity IN (${filters.severity.map(() => "?").join(",")})`;
      params.push(...filters.severity);
    }

    query += " ORDER BY v.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { violations: [], total: 0 };
    }

    const total = rows[0].total_count;
    const violations = rows.map(row => ({
      id: row.id,
      evaluationId: row.evaluation_id,
      violationType: row.violation_type,
      violationDetails: JSON.parse(row.violation_details),
      severity: row.severity as PolicyViolation["severity"],
      remediation: row.remediation ? JSON.parse(row.remediation) : null,
      createdAt: row.created_at,
    }));

    return { violations, total };
  }

  async createGate(
    name: string,
    description: string,
    gateType: "pre-deployment" | "post-deployment" | "runtime",
    rules: string[],
  ): Promise<PolicyGate> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const gate: PolicyGate = {
      id,
      name: name.trim(),
      description: description.trim(),
      gateType,
      rules,
      status: "active",
      createdAt: now,
      updatedAt: now,
    };

    this.db.prepare(`
      INSERT INTO policy_gates (id, name, description, gate_type, rules, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      gate.id,
      gate.name,
      gate.description,
      gate.gateType,
      JSON.stringify(gate.rules),
      gate.status,
      gate.createdAt,
      gate.updatedAt,
    );

    return gate;
  }

  async getGate(id: string): Promise<PolicyGate | null> {
    const row = this.db
      .prepare("SELECT * FROM policy_gates WHERE id = ?")
      .get(id) as any | undefined;

    if (!row) return null;

    return {
      id: row.id,
      name: row.name,
      description: row.description,
      gateType: row.gate_type as PolicyGate["gateType"],
      rules: JSON.parse(row.rules),
      status: row.status as PolicyGate["status"],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  async listGates(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      status?: string[];
      gateType?: string;
    },
  ): Promise<{ gates: PolicyGate[]; total: number }> {
    let query = `
      SELECT g.*, COUNT(*) OVER() as total_count
      FROM policy_gates g
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.status && filters.status.length > 0) {
      query += ` AND g.status IN (${filters.status.map(() => "?").join(",")})`;
      params.push(...filters.status);
    }

    if (filters?.gateType) {
      query += " AND g.gate_type = ?";
      params.push(filters.gateType);
    }

    query += " ORDER BY g.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { gates: [], total: 0 };
    }

    const total = rows[0].total_count;
    const gates = rows.map(row => ({
      id: row.id,
      name: row.name,
      description: row.description,
      gateType: row.gate_type as PolicyGate["gateType"],
      rules: JSON.parse(row.rules),
      status: row.status as PolicyGate["status"],
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));

    return { gates, total };
  }

  async updateGate(
    id: string,
    updates: Partial<Pick<PolicyGate, "name" | "description" | "status" | "rules">>,
  ): Promise<PolicyGate | null> {
    const gate = await this.getGate(id);
    if (!gate) {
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

    if (updates.status !== undefined && updates.status !== gate.status) {
      updateFields.push("status = ?");
      params.push(updates.status);
    }

    if (updates.rules !== undefined) {
      updateFields.push("rules = ?");
      params.push(JSON.stringify(updates.rules));
    }

    if (updateFields.length === 0) {
      return gate;
    }

    updateFields.push("updated_at = ?");
    params.push(now);

    this.db.prepare(`
      UPDATE policy_gates
      SET ${updateFields.join(", ")}
      WHERE id = ?
    `).run(...params, id);

    return await this.getGate(id);
  }

  async createGateEvaluation(
    gateId: string,
    evaluationContext: Record<string, any>,
    overallResult: "pass" | "fail" | "partial",
    evaluationDetails: Record<string, any>[],
  ): Promise<PolicyGateEvaluation> {
    const id = generateUUID();
    const now = new Date().toISOString();

    const gateEvaluation: PolicyGateEvaluation = {
      id,
      gateId,
      evaluationContext,
      overallResult,
      evaluationDetails,
      createdAt: now,
    };

    this.db.prepare(`
      INSERT INTO policy_gate_evaluations (id, gate_id, evaluation_context, overall_result, evaluation_details, created_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      gateEvaluation.id,
      gateEvaluation.gateId,
      JSON.stringify(gateEvaluation.evaluationContext),
      gateEvaluation.overallResult,
      JSON.stringify(gateEvaluation.evaluationDetails),
      gateEvaluation.createdAt,
    );

    return gateEvaluation;
  }

  async listGateEvaluations(
    limit: number = 50,
    offset: number = 0,
    filters?: {
      gateId?: string;
      overallResult?: string[];
    },
  ): Promise<{ evaluations: PolicyGateEvaluation[]; total: number }> {
    let query = `
      SELECT ge.*, COUNT(*) OVER() as total_count
      FROM policy_gate_evaluations ge
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.gateId) {
      query += " AND ge.gate_id = ?";
      params.push(filters.gateId);
    }

    if (filters?.overallResult && filters.overallResult.length > 0) {
      query += ` AND ge.overall_result IN (${filters.overallResult.map(() => "?").join(",")})`;
      params.push(...filters.overallResult);
    }

    query += " ORDER BY ge.created_at DESC LIMIT ? OFFSET ?";
    params.push(limit, offset);

    const rows = this.db.prepare(query).all(...params) as any[];
    
    if (rows.length === 0) {
      return { evaluations: [], total: 0 };
    }

    const total = rows[0].total_count;
    const evaluations = rows.map(row => ({
      id: row.id,
      gateId: row.gate_id,
      evaluationContext: JSON.parse(row.evaluation_context),
      overallResult: row.overall_result as PolicyGateEvaluation["overallResult"],
      evaluationDetails: JSON.parse(row.evaluation_details),
      createdAt: row.created_at,
    }));

    return { evaluations, total };
  }

  async evaluatePolicy(
    resourceType: string,
    resourceId: string,
    action: string,
    subjectId: string,
  ): Promise<{
    evaluations: PolicyEvaluation[];
    violations: PolicyViolation[];
    overallResult: "allow" | "deny" | "audit";
  }> {
    // Get all active rules sorted by priority
    const rules = await this.listRules(1000, 0, { status: ["active"] });
    
    const evaluations: PolicyEvaluation[] = [];
    const violations: PolicyViolation[] = [];
    let overallResult: "allow" | "deny" | "audit" = "allow";

    for (const rule of rules.rules) {
      // Simple policy evaluation logic - in a real implementation, this would be much more complex
      const evaluationResult = this.evaluateRule(rule, resourceType, resourceId, action, subjectId);
      
      const evaluation = await this.createEvaluation(
        rule.id,
        resourceType,
        resourceId,
        action,
        subjectId,
        evaluationResult.result,
        evaluationResult.details,
      );

      evaluations.push(evaluation);

      if (evaluationResult.result === "deny") {
        overallResult = "deny";
        // Create violation
        const violation = await this.createViolation(
          evaluation.id,
          "policy_violation",
          { reason: "Policy rule denied access" },
          "medium",
        );
        violations.push(violation);
      } else if (evaluationResult.result === "audit") {
        if (overallResult !== "deny") {
          overallResult = "audit";
        }
      }
    }

    return { evaluations, violations, overallResult };
  }

  private evaluateRule(
    rule: PolicyRule,
    resourceType: string,
    resourceId: string,
    action: string,
    subjectId: string,
  ): { result: "allow" | "deny" | "audit"; details: Record<string, any> } {
    // Simple evaluation logic - in a real implementation, this would use a policy engine like OPA
    const conditions = rule.conditions;
    const details: Record<string, any> = {
      ruleId: rule.id,
      ruleName: rule.name,
      matched: false,
      conditions: conditions,
    };

    // Example condition evaluation
    if (conditions.resourceType && conditions.resourceType !== resourceType) {
      return { result: "allow", details: { ...details, reason: "Resource type mismatch" } };
    }

    if (conditions.resourceId && conditions.resourceId !== resourceId) {
      return { result: "allow", details: { ...details, reason: "Resource ID mismatch" } };
    }

    if (conditions.action && conditions.action !== action) {
      return { result: "allow", details: { ...details, reason: "Action mismatch" } };
    }

    if (conditions.subjectId && conditions.subjectId !== subjectId) {
      return { result: "allow", details: { ...details, reason: "Subject mismatch" } };
    }

    // If we get here, the rule matches
    details.matched = true;
    
    // Determine result based on actions
    if (rule.actions.includes("deny")) {
      return { result: "deny", details: { ...details, reason: "Rule denies access" } };
    } else if (rule.actions.includes("require_approval")) {
      return { result: "audit", details: { ...details, reason: "Rule requires approval before action" } };
    } else if (rule.actions.includes("warn")) {
      return { result: "audit", details: { ...details, reason: "Rule emitted warning" } };
    } else if (rule.actions.includes("audit")) {
      return { result: "audit", details: { ...details, reason: "Rule requires audit" } };
    }

    return { result: "allow", details: { ...details, reason: "Rule allows access" } };
  }
}

const buildPolicyEngineRouter = (context: ApiPluginContext) => {
  const router = Router();
  const policyService = new PolicyEngineService(context.sqlitePath);

  // Cache middleware for read operations
  const policyCacheMiddleware = createCacheMiddleware({
    ttl: 300000, // 5 minutes
    condition: (req) => req.method === "GET",
  });

  // Create policy rule
  router.post(
    "/rules",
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
        conditions: {
          type: "object",
          required: true,
        },
        actions: {
          type: "array",
          required: true,
          items: {
            type: "string",
            enum: ["allow", "warn", "deny", "require_approval", "audit"],
          },
        },
        priority: {
          type: "number",
          required: true,
          min: 0,
          max: 1000,
        },
      },
    }),
    context.guards.permission("policies:create"),
    (req: any, res) => {
      const { name, description, conditions, actions, priority } = req.body;
      const rule = policyService.createRule(name, description, conditions, actions, priority);
      res.status(201).json({ ok: true, data: rule });
    },
  );

  // List policy rules
  router.get(
    "/rules",
    policyCacheMiddleware,
    context.guards.permission("policies:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.status) {
        const statusValue = req.query.status;
        filters.status = Array.isArray(statusValue) ? statusValue[0] : String(statusValue);
      }

      const result = await policyService.listRules(limit, offset, filters);
      const { rules, total } = result;
      res.json({
        ok: true,
        data: rules,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Get policy rule by ID
  router.get(
    "/rules/:id",
    policyCacheMiddleware,
    context.guards.permission("policies:read"),
    (req: any, res) => {
      const rule = policyService.getRule(req.params.id);
      if (!rule) {
        return res.status(404).json({ ok: false, error: "Policy rule not found" });
      }
      res.json({ ok: true, data: rule });
    },
  );

  // Update policy rule
  router.put(
    "/rules/:id",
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
        conditions: {
          type: "object",
        },
        actions: {
          type: "array",
          items: {
            type: "string",
            enum: ["allow", "warn", "deny", "require_approval", "audit"],
          },
        },
        priority: {
          type: "number",
          min: 0,
          max: 1000,
        },
      },
    }),
    context.guards.permission("policies:update"),
    (req: any, res) => {
      const rule = policyService.updateRule(req.params.id, req.body);
      if (!rule) {
        return res.status(404).json({ ok: false, error: "Policy rule not found" });
      }
      res.json({ ok: true, data: rule });
    },
  );

  // Create policy evaluation
  router.post(
    "/evaluations",
    InputValidator.createMiddleware({
      body: {
        ruleId: {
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
        subjectId: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        evaluationResult: {
          type: "string",
          required: true,
          enum: ["allow", "deny", "audit"],
        },
        evaluationDetails: {
          type: "object",
          required: true,
        },
      },
    }),
    context.guards.permission("policies:evaluate"),
    (req: any, res) => {
      const { ruleId, resourceType, resourceId, action, subjectId, evaluationResult, evaluationDetails } = req.body;
      const evaluation = policyService.createEvaluation(ruleId, resourceType, resourceId, action, subjectId, evaluationResult, evaluationDetails);
      res.status(201).json({ ok: true, data: evaluation });
    },
  );

  // List policy evaluations
  router.get(
    "/evaluations",
    policyCacheMiddleware,
    context.guards.permission("policies:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.ruleId) {
        filters.ruleId = String(req.query.ruleId);
      }
      if (req.query.resourceType) {
        filters.resourceType = String(req.query.resourceType);
      }
      if (req.query.resourceId) {
        filters.resourceId = String(req.query.resourceId);
      }
      if (req.query.subjectId) {
        filters.subjectId = String(req.query.subjectId);
      }
      if (req.query.evaluationResult) {
        const resultValue = req.query.evaluationResult;
        filters.evaluationResult = Array.isArray(resultValue) ? resultValue : [String(resultValue)];
      }

      const result = await policyService.listEvaluations(limit, offset, filters);
      const { evaluations, total } = result;
      res.json({
        ok: true,
        data: evaluations,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Create policy violation
  router.post(
    "/violations",
    InputValidator.createMiddleware({
      body: {
        evaluationId: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        violationType: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        violationDetails: {
          type: "object",
          required: true,
        },
        severity: {
          type: "string",
          required: true,
          enum: ["low", "medium", "high", "critical"],
        },
        remediation: {
          type: "object",
        },
      },
    }),
    context.guards.permission("policies:violate"),
    (req: any, res) => {
      const { evaluationId, violationType, violationDetails, severity, remediation } = req.body;
      const violation = policyService.createViolation(evaluationId, violationType, violationDetails, severity, remediation);
      res.status(201).json({ ok: true, data: violation });
    },
  );

  // List policy violations
  router.get(
    "/violations",
    policyCacheMiddleware,
    context.guards.permission("policies:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.evaluationId) {
        filters.evaluationId = String(req.query.evaluationId);
      }
      if (req.query.violationType) {
        filters.violationType = String(req.query.violationType);
      }
      if (req.query.severity) {
        const severityValue = req.query.severity;
        filters.severity = Array.isArray(severityValue) ? severityValue : [String(severityValue)];
      }

      const result = await policyService.listViolations(limit, offset, filters);
      const { violations, total } = result;
      res.json({
        ok: true,
        data: violations,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Create policy gate
  router.post(
    "/gates",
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
        gateType: {
          type: "string",
          required: true,
          enum: ["pre-deployment", "post-deployment", "runtime"],
        },
        rules: {
          type: "array",
          required: true,
          items: {
            type: "string",
            minLength: 1,
            maxLength: 100,
          },
        },
      },
    }),
    context.guards.permission("policies:create"),
    (req: any, res) => {
      const { name, description, gateType, rules } = req.body;
      const gate = policyService.createGate(name, description, gateType, rules);
      res.status(201).json({ ok: true, data: gate });
    },
  );

  // List policy gates
  router.get(
    "/gates",
    policyCacheMiddleware,
    context.guards.permission("policies:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.status) {
        const statusValue = req.query.status;
        filters.status = Array.isArray(statusValue) ? statusValue[0] : String(statusValue);
      }
      if (req.query.gateType) {
        filters.gateType = String(req.query.gateType);
      }

      const result = await policyService.listGates(limit, offset, filters);
      const { gates, total } = result;
      res.json({
        ok: true,
        data: gates,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Get policy gate by ID
  router.get(
    "/gates/:id",
    policyCacheMiddleware,
    context.guards.permission("policies:read"),
    (req: any, res) => {
      const gate = policyService.getGate(req.params.id);
      if (!gate) {
        return res.status(404).json({ ok: false, error: "Policy gate not found" });
      }
      res.json({ ok: true, data: gate });
    },
  );

  // Update policy gate
  router.put(
    "/gates/:id",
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
        rules: {
          type: "array",
          items: {
            type: "string",
            minLength: 1,
            maxLength: 100,
          },
        },
      },
    }),
    context.guards.permission("policies:update"),
    (req: any, res) => {
      const gate = policyService.updateGate(req.params.id, req.body);
      if (!gate) {
        return res.status(404).json({ ok: false, error: "Policy gate not found" });
      }
      res.json({ ok: true, data: gate });
    },
  );

  // Create policy gate evaluation
  router.post(
    "/gate-evaluations",
    InputValidator.createMiddleware({
      body: {
        gateId: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
        evaluationContext: {
          type: "object",
          required: true,
        },
        overallResult: {
          type: "string",
          required: true,
          enum: ["pass", "fail", "partial"],
        },
        evaluationDetails: {
          type: "array",
          required: true,
          items: {
            type: "object",
          },
        },
      },
    }),
    context.guards.permission("policies:evaluate"),
    (req: any, res) => {
      const { gateId, evaluationContext, overallResult, evaluationDetails } = req.body;
      const gateEvaluation = policyService.createGateEvaluation(gateId, evaluationContext, overallResult, evaluationDetails);
      res.status(201).json({ ok: true, data: gateEvaluation });
    },
  );

  // List policy gate evaluations
  router.get(
    "/gate-evaluations",
    policyCacheMiddleware,
    context.guards.permission("policies:list"),
    async (req, res) => {
      const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 50));
      const offset = Math.max(0, parseInt(req.query.offset as string) || 0);

      const filters: any = {};
      if (req.query.gateId) {
        filters.gateId = String(req.query.gateId);
      }
      if (req.query.overallResult) {
        const resultValue = req.query.overallResult;
        filters.overallResult = Array.isArray(resultValue) ? resultValue : [String(resultValue)];
      }

      const result = await policyService.listGateEvaluations(limit, offset, filters);
      const { evaluations, total } = result;
      res.json({
        ok: true,
        data: evaluations,
        pagination: {
          total,
          limit,
          offset,
          pages: Math.ceil(total / limit),
        },
      });
    },
  );

  // Policy evaluation endpoint
  router.post(
    "/evaluate",
    InputValidator.createMiddleware({
      body: {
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
        subjectId: {
          type: "string",
          required: true,
          minLength: 1,
          maxLength: 100,
        },
      },
    }),
    context.guards.permission("policies:evaluate"),
    async (req: any, res) => {
      const { resourceType, resourceId, action, subjectId } = req.body;
      const result = await policyService.evaluatePolicy(resourceType, resourceId, action, subjectId);
      res.json({ ok: true, data: result });
    },
  );

  return router;
};

export const policyEngineApiPlugin: ApiPluginDefinition = {
  id: "policy-engine",
  mountPath: "/plugin/policy-engine",
  register: (app, context) => {
    app.use("/plugin/policy-engine", buildPolicyEngineRouter(context));
  },
};
