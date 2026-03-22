import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type NotificationRule = {
  id: string;
  name: string;
  eventType: string;
  severity: "info" | "warn" | "error";
  channelId: string;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
};

type NotificationDelivery = {
  id: string;
  ruleId: string | null;
  channelId: string;
  eventType: string;
  severity: "info" | "warn" | "error";
  status: "success" | "failed";
  detail: string;
  createdAt: string;
};

const asBoolean = (value: unknown): boolean => value === 1 || value === true || value === "1";

class SqliteNotificationStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS notification_channels (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        type TEXT NOT NULL,
        target TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS notification_rules (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        event_type TEXT NOT NULL,
        severity TEXT NOT NULL,
        channel_id TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS notification_deliveries (
        id TEXT PRIMARY KEY,
        rule_id TEXT,
        channel_id TEXT NOT NULL,
        event_type TEXT NOT NULL,
        severity TEXT NOT NULL,
        status TEXT NOT NULL,
        detail TEXT,
        created_at TEXT NOT NULL
      );
    `);
    this.seedDefaultChannel();
  }

  private seedDefaultChannel() {
    const row = this.db
      .prepare("SELECT id FROM notification_channels LIMIT 1")
      .get() as { id: string } | undefined;
    if (row?.id) {
      return;
    }
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO notification_channels (id, name, type, target, enabled, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run("channel_default", "Primary Webhook", "webhook", "https://example.local/webhook", 1, now, now);
  }

  listRules(): NotificationRule[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            event_type AS eventType,
            severity,
            channel_id AS channelId,
            enabled,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM notification_rules
          ORDER BY created_at DESC
        `,
      )
      .all() as Array<Omit<NotificationRule, "enabled"> & { enabled: unknown }>;
    return rows.map((row) => ({ ...row, enabled: asBoolean(row.enabled) }));
  }

  createRule(input: {
    name: string;
    eventType: string;
    severity: "info" | "warn" | "error";
    channelId: string;
    enabled: boolean;
  }): NotificationRule {
    const now = new Date().toISOString();
    const rule: NotificationRule = {
      id: `rule_${crypto.randomUUID()}`,
      name: input.name.trim(),
      eventType: input.eventType.trim(),
      severity: input.severity,
      channelId: input.channelId.trim(),
      enabled: Boolean(input.enabled),
      createdAt: now,
      updatedAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO notification_rules (id, name, event_type, severity, channel_id, enabled, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        rule.id,
        rule.name,
        rule.eventType,
        rule.severity,
        rule.channelId,
        rule.enabled ? 1 : 0,
        rule.createdAt,
        rule.updatedAt,
      );

    return rule;
  }

  updateRule(
    id: string,
    input: Partial<{
      name: string;
      eventType: string;
      severity: "info" | "warn" | "error";
      channelId: string;
      enabled: boolean;
    }>,
  ): NotificationRule | null {
    const existing = this.db
      .prepare(
        `
          SELECT id, name, event_type AS eventType, severity, channel_id AS channelId, enabled, created_at AS createdAt, updated_at AS updatedAt
          FROM notification_rules
          WHERE id = ?
        `,
      )
      .get(id) as (Omit<NotificationRule, "enabled"> & { enabled: unknown }) | undefined;
    if (!existing) {
      return null;
    }
    const next: NotificationRule = {
      ...existing,
      name: input.name !== undefined ? input.name.trim() : existing.name,
      eventType: input.eventType !== undefined ? input.eventType.trim() : existing.eventType,
      severity: input.severity ?? existing.severity,
      channelId: input.channelId !== undefined ? input.channelId.trim() : existing.channelId,
      enabled: input.enabled !== undefined ? Boolean(input.enabled) : asBoolean(existing.enabled),
      updatedAt: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
          UPDATE notification_rules
          SET name = ?, event_type = ?, severity = ?, channel_id = ?, enabled = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        next.name,
        next.eventType,
        next.severity,
        next.channelId,
        next.enabled ? 1 : 0,
        next.updatedAt,
        id,
      );

    return next;
  }

  recordDelivery(input: {
    ruleId: string | null;
    channelId: string;
    eventType: string;
    severity: "info" | "warn" | "error";
    status: "success" | "failed";
    detail: string;
  }) {
    this.db
      .prepare(
        `
          INSERT INTO notification_deliveries (id, rule_id, channel_id, event_type, severity, status, detail, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        `delivery_${crypto.randomUUID()}`,
        input.ruleId,
        input.channelId,
        input.eventType,
        input.severity,
        input.status,
        input.detail,
        new Date().toISOString(),
      );
  }

  listDeliveries(limit: number): NotificationDelivery[] {
    const safeLimit = Number.isFinite(limit) ? Math.min(Math.max(Math.floor(limit), 1), 200) : 50;
    return this.db
      .prepare(
        `
          SELECT
            id,
            rule_id AS ruleId,
            channel_id AS channelId,
            event_type AS eventType,
            severity,
            status,
            detail,
            created_at AS createdAt
          FROM notification_deliveries
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(safeLimit) as NotificationDelivery[];
  }
}

const storeByPath = new Map<string, SqliteNotificationStore>();
const getStore = (sqlitePath: string): SqliteNotificationStore => {
  const existing = storeByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new SqliteNotificationStore(sqlitePath);
  storeByPath.set(sqlitePath, created);
  return created;
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/rules", context.guards.permission("notifications:list"), (_req, res) => {
    res.json({ data: store.listRules() });
  });

  router.get("/deliveries", context.guards.permission("notifications:list"), (req, res) => {
    const limit = Number(req.query.limit);
    res.json({ data: store.listDeliveries(limit) });
  });

  router.post("/rules", context.guards.permission("notifications:update"), (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const eventType = typeof req.body?.eventType === "string" ? req.body.eventType.trim() : "";
    const severity = req.body?.severity;
    const channelId = typeof req.body?.channelId === "string" ? req.body.channelId.trim() : "channel_default";
    const enabled = req.body?.enabled !== false;

    if (!name || !eventType || (severity !== "info" && severity !== "warn" && severity !== "error")) {
      res.status(400).json({ ok: false, error: "Invalid notification rule payload" });
      return;
    }

    const created = store.createRule({ name, eventType, severity, channelId, enabled });
    res.status(201).json({ ok: true, data: created });
  });

  router.put("/rules/:id", context.guards.permission("notifications:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Rule id is required" });
      return;
    }
    const next = store.updateRule(id, {
      name: typeof req.body?.name === "string" ? req.body.name : undefined,
      eventType: typeof req.body?.eventType === "string" ? req.body.eventType : undefined,
      severity:
        req.body?.severity === "info" || req.body?.severity === "warn" || req.body?.severity === "error"
          ? req.body.severity
          : undefined,
      channelId: typeof req.body?.channelId === "string" ? req.body.channelId : undefined,
      enabled: typeof req.body?.enabled === "boolean" ? req.body.enabled : undefined,
    });
    if (!next) {
      res.status(404).json({ ok: false, error: "Rule not found" });
      return;
    }
    res.json({ ok: true, data: next });
  });

  router.post("/test", context.guards.permission("notifications:test"), (req, res) => {
    const eventType = typeof req.body?.eventType === "string" ? req.body.eventType.trim() : "notifications.test";
    const severity =
      req.body?.severity === "warn" || req.body?.severity === "error" ? req.body.severity : "info";
    store.recordDelivery({
      ruleId: null,
      channelId: "channel_default",
      eventType,
      severity,
      status: "success",
      detail: "Test notification accepted",
    });
    res.json({
      ok: true,
      data: {
        eventType,
        severity,
        accepted: true,
        timestamp: new Date().toISOString(),
      },
    });
  });

  return router;
};

export const notificationsApiPlugin: ApiPluginDefinition = {
  id: "custom-notifications",
  mountPath: "/plugin/notifications",
  register: (app, context) => {
    app.use("/plugin/notifications", buildRouter(context));
  },
};
