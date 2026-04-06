import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type WebhookProvider = "generic" | "discord";
type DeliveryStatus = "pending" | "retrying" | "success" | "failed";

interface WebhookEndpointRecord {
  id: string;
  name: string;
  url: string;
  enabled: boolean;
  eventFilters: string[];
  secret: string | null;
  headers: Record<string, string>;
  provider: WebhookProvider;
  maxAttempts: number;
  createdAt: string;
  updatedAt: string;
}

interface WebhookDeliveryRecord {
  id: string;
  endpointId: string;
  endpointName: string;
  eventName: string;
  status: DeliveryStatus;
  attempts: number;
  maxAttempts: number;
  responseStatus: number | null;
  lastError: string | null;
  payload: unknown;
  createdAt: string;
  updatedAt: string;
  lastAttemptAt: string | null;
  nextAttemptAt: string | null;
}

interface WebhookEventPayload {
  id: string;
  event: string;
  timestamp: string;
  actor: {
    id: string | null;
    email: string | null;
    role: string | null;
  };
  target: {
    userId: string | null;
    email: string | null;
  };
  source: {
    ip: string;
    correlationId: string;
    traceId: string;
  };
  data: unknown;
}

interface DispatchTask {
  deliveryId: string;
  endpoint: WebhookEndpointRecord;
  event: WebhookEventPayload;
}

const asBoolean = (value: unknown): boolean => value === true || value === 1 || value === "1";

const parseJsonObject = (value: string): Record<string, string> => {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const entries = Object.entries(parsed).filter(
      (entry): entry is [string, string] => typeof entry[0] === "string" && typeof entry[1] === "string",
    );
    return Object.fromEntries(entries);
  } catch {
    return {};
  }
};

const parseJsonStringArray = (value: string): string[] => {
  try {
    const parsed = JSON.parse(value) as unknown;
    if (!Array.isArray(parsed)) {
      return ["*"];
    }
    const items = parsed.filter((item): item is string => typeof item === "string").map((item) => item.trim());
    return items.length > 0 ? items : ["*"];
  } catch {
    return ["*"];
  }
};

class SqliteWebhookStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS webhook_endpoints (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        url TEXT NOT NULL,
        enabled INTEGER NOT NULL,
        event_filters TEXT NOT NULL,
        secret TEXT,
        headers TEXT NOT NULL,
        provider TEXT NOT NULL,
        max_attempts INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_webhook_endpoints_enabled
        ON webhook_endpoints(enabled);

      CREATE TABLE IF NOT EXISTS webhook_deliveries (
        id TEXT PRIMARY KEY,
        endpoint_id TEXT NOT NULL,
        endpoint_name TEXT NOT NULL,
        event_name TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL,
        max_attempts INTEGER NOT NULL,
        response_status INTEGER,
        last_error TEXT,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_attempt_at TEXT,
        next_attempt_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_created
        ON webhook_deliveries(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_webhook_deliveries_endpoint
        ON webhook_deliveries(endpoint_id, created_at DESC);
    `);
  }

  private mapEndpointRow(row: Record<string, unknown>): WebhookEndpointRecord {
    return {
      id: String(row.id ?? ""),
      name: String(row.name ?? ""),
      url: String(row.url ?? ""),
      enabled: asBoolean(row.enabled),
      eventFilters: parseJsonStringArray(String(row.event_filters ?? "[]")),
      secret: row.secret === null || row.secret === undefined ? null : String(row.secret),
      headers: parseJsonObject(String(row.headers ?? "{}")),
      provider: row.provider === "discord" ? "discord" : "generic",
      maxAttempts: Number(row.max_attempts ?? 3),
      createdAt: String(row.created_at ?? ""),
      updatedAt: String(row.updated_at ?? ""),
    };
  }

  listEndpoints(): WebhookEndpointRecord[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            url,
            enabled,
            event_filters,
            secret,
            headers,
            provider,
            max_attempts,
            created_at,
            updated_at
          FROM webhook_endpoints
          ORDER BY created_at DESC
        `,
      )
      .all() as Record<string, unknown>[];
    return rows.map((row) => this.mapEndpointRow(row));
  }

  listEnabledByEvent(eventName: string): WebhookEndpointRecord[] {
    return this.listEndpoints().filter((endpoint) => {
      if (!endpoint.enabled) {
        return false;
      }
      if (endpoint.eventFilters.includes("*")) {
        return true;
      }
      return endpoint.eventFilters.includes(eventName);
    });
  }

  createEndpoint(input: {
    name: string;
    url: string;
    enabled: boolean;
    eventFilters: string[];
    secret: string | null;
    headers: Record<string, string>;
    provider: WebhookProvider;
    maxAttempts: number;
  }): WebhookEndpointRecord {
    const now = new Date().toISOString();
    const id = `wh_${crypto.randomUUID()}`;

    this.db
      .prepare(
        `
          INSERT INTO webhook_endpoints (
            id,
            name,
            url,
            enabled,
            event_filters,
            secret,
            headers,
            provider,
            max_attempts,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        input.name,
        input.url,
        input.enabled ? 1 : 0,
        JSON.stringify(input.eventFilters),
        input.secret,
        JSON.stringify(input.headers),
        input.provider,
        input.maxAttempts,
        now,
        now,
      );

    const created = this.findEndpointById(id);
    if (!created) {
      throw new Error("Webhook endpoint creation failed");
    }
    return created;
  }

  updateEndpoint(
    id: string,
    input: Partial<{
      name: string;
      url: string;
      enabled: boolean;
      eventFilters: string[];
      secret: string | null;
      headers: Record<string, string>;
      provider: WebhookProvider;
      maxAttempts: number;
    }>,
  ): WebhookEndpointRecord | null {
    const current = this.findEndpointById(id);
    if (!current) {
      return null;
    }
    const next = {
      ...current,
      ...input,
      updatedAt: new Date().toISOString(),
    };
    this.db
      .prepare(
        `
          UPDATE webhook_endpoints
          SET
            name = ?,
            url = ?,
            enabled = ?,
            event_filters = ?,
            secret = ?,
            headers = ?,
            provider = ?,
            max_attempts = ?,
            updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        next.name,
        next.url,
        next.enabled ? 1 : 0,
        JSON.stringify(next.eventFilters),
        next.secret,
        JSON.stringify(next.headers),
        next.provider,
        next.maxAttempts,
        next.updatedAt,
        id,
      );
    return this.findEndpointById(id);
  }

  findEndpointById(id: string): WebhookEndpointRecord | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            url,
            enabled,
            event_filters,
            secret,
            headers,
            provider,
            max_attempts,
            created_at,
            updated_at
          FROM webhook_endpoints
          WHERE id = ?
        `,
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapEndpointRow(row) : null;
  }

  deleteEndpoint(id: string): boolean {
    const result = this.db.prepare("DELETE FROM webhook_endpoints WHERE id = ?").run(id);
    return result.changes > 0;
  }

  createDelivery(input: {
    endpoint: WebhookEndpointRecord;
    eventName: string;
    payload: unknown;
  }): WebhookDeliveryRecord {
    const now = new Date().toISOString();
    const id = `whd_${crypto.randomUUID()}`;
    this.db
      .prepare(
        `
          INSERT INTO webhook_deliveries (
            id,
            endpoint_id,
            endpoint_name,
            event_name,
            status,
            attempts,
            max_attempts,
            response_status,
            last_error,
            payload,
            created_at,
            updated_at,
            last_attempt_at,
            next_attempt_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL, NULL)
        `,
      )
      .run(
        id,
        input.endpoint.id,
        input.endpoint.name,
        input.eventName,
        "pending",
        0,
        input.endpoint.maxAttempts,
        JSON.stringify(input.payload),
        now,
        now,
      );
    const created = this.findDeliveryById(id);
    if (!created) {
      throw new Error("Webhook delivery creation failed");
    }
    return created;
  }

  private mapDeliveryRow(row: Record<string, unknown>): WebhookDeliveryRecord {
    return {
      id: String(row.id ?? ""),
      endpointId: String(row.endpoint_id ?? ""),
      endpointName: String(row.endpoint_name ?? ""),
      eventName: String(row.event_name ?? ""),
      status: row.status === "success" || row.status === "failed" || row.status === "retrying" ? row.status : "pending",
      attempts: Number(row.attempts ?? 0),
      maxAttempts: Number(row.max_attempts ?? 3),
      responseStatus: row.response_status === null || row.response_status === undefined ? null : Number(row.response_status),
      lastError: row.last_error === null || row.last_error === undefined ? null : String(row.last_error),
      payload: (() => {
        try {
          return JSON.parse(String(row.payload ?? "{}")) as unknown;
        } catch {
          return String(row.payload ?? "{}");
        }
      })(),
      createdAt: String(row.created_at ?? ""),
      updatedAt: String(row.updated_at ?? ""),
      lastAttemptAt:
        row.last_attempt_at === null || row.last_attempt_at === undefined ? null : String(row.last_attempt_at),
      nextAttemptAt:
        row.next_attempt_at === null || row.next_attempt_at === undefined ? null : String(row.next_attempt_at),
    };
  }

  private findDeliveryById(id: string): WebhookDeliveryRecord | null {
    const row = this.db
      .prepare(
        `
          SELECT
            id,
            endpoint_id,
            endpoint_name,
            event_name,
            status,
            attempts,
            max_attempts,
            response_status,
            last_error,
            payload,
            created_at,
            updated_at,
            last_attempt_at,
            next_attempt_at
          FROM webhook_deliveries
          WHERE id = ?
        `,
      )
      .get(id) as Record<string, unknown> | undefined;
    return row ? this.mapDeliveryRow(row) : null;
  }

  updateDelivery(
    id: string,
    input: Partial<{
      status: DeliveryStatus;
      attempts: number;
      responseStatus: number | null;
      lastError: string | null;
      lastAttemptAt: string | null;
      nextAttemptAt: string | null;
    }>,
  ): WebhookDeliveryRecord | null {
    const current = this.findDeliveryById(id);
    if (!current) {
      return null;
    }
    const next = {
      ...current,
      ...input,
      updatedAt: new Date().toISOString(),
    };
    this.db
      .prepare(
        `
          UPDATE webhook_deliveries
          SET
            status = ?,
            attempts = ?,
            response_status = ?,
            last_error = ?,
            updated_at = ?,
            last_attempt_at = ?,
            next_attempt_at = ?
          WHERE id = ?
        `,
      )
      .run(
        next.status,
        next.attempts,
        next.responseStatus,
        next.lastError,
        next.updatedAt,
        next.lastAttemptAt,
        next.nextAttemptAt,
        id,
      );
    return this.findDeliveryById(id);
  }

  listDeliveries(input: { endpointId?: string; limit?: number }): WebhookDeliveryRecord[] {
    const limit = Math.max(1, Math.min(input.limit ?? 100, 500));
    if (input.endpointId) {
      const rows = this.db
        .prepare(
          `
            SELECT
              id,
              endpoint_id,
              endpoint_name,
              event_name,
              status,
              attempts,
              max_attempts,
              response_status,
              last_error,
              payload,
              created_at,
              updated_at,
              last_attempt_at,
              next_attempt_at
            FROM webhook_deliveries
            WHERE endpoint_id = ?
            ORDER BY created_at DESC
            LIMIT ?
          `,
        )
        .all(input.endpointId, limit) as Record<string, unknown>[];
      return rows.map((row) => this.mapDeliveryRow(row));
    }

    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            endpoint_id,
            endpoint_name,
            event_name,
            status,
            attempts,
            max_attempts,
            response_status,
            last_error,
            payload,
            created_at,
            updated_at,
            last_attempt_at,
            next_attempt_at
          FROM webhook_deliveries
          ORDER BY created_at DESC
          LIMIT ?
        `,
      )
      .all(limit) as Record<string, unknown>[];
    return rows.map((row) => this.mapDeliveryRow(row));
  }
}

const toDiscordPayload = (event: WebhookEventPayload) => {
  const actor = event.actor.email ?? event.actor.id ?? "system";
  return {
    content: `[${event.event}] status=${(event.data as { status?: string } | null)?.status ?? "n/a"} actor=${actor}`,
    embeds: [
      {
        title: event.event,
        timestamp: event.timestamp,
        description: "Webhook event notification",
        fields: [
          {
            name: "Correlation ID",
            value: event.source.correlationId || "-",
            inline: true,
          },
          {
            name: "Trace ID",
            value: event.source.traceId || "-",
            inline: true,
          },
        ],
      },
    ],
  };
};

const signPayload = (secret: string, body: string): string => {
  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(body);
  return `sha256=${hmac.digest("hex")}`;
};

class WebhookDispatcher {
  constructor(private readonly store: SqliteWebhookStore) {}

  emit(event: WebhookEventPayload): void {
    const endpoints = this.store.listEnabledByEvent(event.event);
    for (const endpoint of endpoints) {
      const delivery = this.store.createDelivery({
        endpoint,
        eventName: event.event,
        payload: event,
      });
      const task: DispatchTask = {
        deliveryId: delivery.id,
        endpoint,
        event,
      };
      this.schedule(task, 1, 0);
    }
  }

  dispatchEndpoint(endpoint: WebhookEndpointRecord, event: WebhookEventPayload): string {
    const delivery = this.store.createDelivery({
      endpoint,
      eventName: event.event,
      payload: event,
    });
    const task: DispatchTask = {
      deliveryId: delivery.id,
      endpoint,
      event,
    };
    this.schedule(task, 1, 0);
    return delivery.id;
  }

  private schedule(task: DispatchTask, attempt: number, delayMs: number): void {
    const nextAttemptAt = delayMs > 0 ? new Date(Date.now() + delayMs).toISOString() : null;
    this.store.updateDelivery(task.deliveryId, {
      status: attempt === 1 ? "pending" : "retrying",
      nextAttemptAt,
    });
    const timer = setTimeout(() => {
      void this.deliver(task, attempt);
    }, delayMs);
    timer.unref?.();
  }

  private async deliver(task: DispatchTask, attempt: number): Promise<void> {
    const eventPayload =
      task.endpoint.provider === "discord" ? toDiscordPayload(task.event) : task.event;
    const body = JSON.stringify(eventPayload);
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "User-Agent": "enterprise-dashboard-webhook/1.0",
      ...task.endpoint.headers,
    };
    if (task.endpoint.secret) {
      headers["X-Webhook-Signature"] = signPayload(task.endpoint.secret, body);
    }

    const attemptedAt = new Date().toISOString();
    try {
      const response = await fetch(task.endpoint.url, {
        method: "POST",
        headers,
        body,
      });
      if (response.ok) {
        this.store.updateDelivery(task.deliveryId, {
          status: "success",
          attempts: attempt,
          responseStatus: response.status,
          lastError: null,
          lastAttemptAt: attemptedAt,
          nextAttemptAt: null,
        });
        return;
      }

      const failureMessage = `HTTP ${response.status}`;
      if (attempt >= task.endpoint.maxAttempts) {
        this.store.updateDelivery(task.deliveryId, {
          status: "failed",
          attempts: attempt,
          responseStatus: response.status,
          lastError: failureMessage,
          lastAttemptAt: attemptedAt,
          nextAttemptAt: null,
        });
        return;
      }

      const delayMs = Math.min(30_000, 1000 * 2 ** (attempt - 1));
      this.store.updateDelivery(task.deliveryId, {
        status: "retrying",
        attempts: attempt,
        responseStatus: response.status,
        lastError: failureMessage,
        lastAttemptAt: attemptedAt,
        nextAttemptAt: new Date(Date.now() + delayMs).toISOString(),
      });
      this.schedule(task, attempt + 1, delayMs);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Webhook delivery failed";
      if (attempt >= task.endpoint.maxAttempts) {
        this.store.updateDelivery(task.deliveryId, {
          status: "failed",
          attempts: attempt,
          responseStatus: null,
          lastError: message,
          lastAttemptAt: attemptedAt,
          nextAttemptAt: null,
        });
        return;
      }
      const delayMs = Math.min(30_000, 1000 * 2 ** (attempt - 1));
      this.store.updateDelivery(task.deliveryId, {
        status: "retrying",
        attempts: attempt,
        responseStatus: null,
        lastError: message,
        lastAttemptAt: attemptedAt,
        nextAttemptAt: new Date(Date.now() + delayMs).toISOString(),
      });
      this.schedule(task, attempt + 1, delayMs);
    }
  }
}

let webhookStore: SqliteWebhookStore | null = null;
let webhookDispatcher: WebhookDispatcher | null = null;

const initWebhookInfra = (sqlitePath: string): void => {
  if (!webhookStore) {
    webhookStore = new SqliteWebhookStore(sqlitePath);
  }
  if (!webhookDispatcher) {
    webhookDispatcher = new WebhookDispatcher(webhookStore);
  }
};

const normalizeEventFilters = (input: unknown): string[] => {
  if (!Array.isArray(input)) {
    return ["*"];
  }
  const values = input.filter((item): item is string => typeof item === "string").map((item) => item.trim());
  return values.length > 0 ? values : ["*"];
};

const normalizeHeaders = (input: unknown): Record<string, string> => {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const entries = Object.entries(input).filter(
    (entry): entry is [string, string] => typeof entry[0] === "string" && typeof entry[1] === "string",
  );
  return Object.fromEntries(entries);
};

export const emitWebhookEvent = (event: Omit<WebhookEventPayload, "id" | "timestamp">): void => {
  if (!webhookDispatcher) {
    return;
  }
  webhookDispatcher.emit({
    id: `evt_${crypto.randomUUID()}`,
    timestamp: new Date().toISOString(),
    ...event,
  });
};

const buildWebhooksRouter = (context: ApiPluginContext) => {
  initWebhookInfra(context.sqlitePath);
  const router = Router();

  router.get("/endpoints", context.guards.permission("webhooks:list"), (_req, res) => {
    const data =
      webhookStore?.listEndpoints().map((endpoint) => ({
        ...endpoint,
        secret: undefined,
        hasSecret: Boolean(endpoint.secret),
      })) ?? [];
    res.json({ data });
  });

  router.post("/endpoints", context.guards.permission("webhooks:update"), (req, res) => {
    const name = String(req.body?.name ?? "").trim();
    const url = String(req.body?.url ?? "").trim();
    if (!name || !url) {
      res.status(400).json({ error: "name and url are required" });
      return;
    }
    const providerRaw = String(req.body?.provider ?? "generic").trim().toLowerCase();
    const provider: WebhookProvider = providerRaw === "discord" ? "discord" : "generic";
    const secret = typeof req.body?.secret === "string" && req.body.secret.trim() ? req.body.secret.trim() : null;
    const maxAttemptsRaw = Number(req.body?.maxAttempts ?? 3);
    const maxAttempts = Number.isFinite(maxAttemptsRaw) ? Math.max(1, Math.min(10, Math.floor(maxAttemptsRaw))) : 3;

    const created = webhookStore?.createEndpoint({
      name,
      url,
      enabled: req.body?.enabled !== false,
      eventFilters: normalizeEventFilters(req.body?.eventFilters),
      secret,
      headers: normalizeHeaders(req.body?.headers),
      provider,
      maxAttempts,
    });
    if (!created) {
      res.status(500).json({ error: "Unable to create webhook endpoint" });
      return;
    }
    res.status(201).json({
      data: {
        ...created,
        secret: undefined,
        hasSecret: Boolean(created.secret),
      },
    });
  });

  router.put("/endpoints/:id", context.guards.permission("webhooks:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ error: "Endpoint id is required" });
      return;
    }
    const patch: Parameters<SqliteWebhookStore["updateEndpoint"]>[1] = {};
    if (typeof req.body?.name === "string") {
      patch.name = req.body.name.trim();
    }
    if (typeof req.body?.url === "string") {
      patch.url = req.body.url.trim();
    }
    if (typeof req.body?.enabled === "boolean") {
      patch.enabled = req.body.enabled;
    }
    if (req.body?.eventFilters !== undefined) {
      patch.eventFilters = normalizeEventFilters(req.body.eventFilters);
    }
    if (req.body?.headers !== undefined) {
      patch.headers = normalizeHeaders(req.body.headers);
    }
    if (req.body?.secret !== undefined) {
      patch.secret = typeof req.body.secret === "string" && req.body.secret.trim() ? req.body.secret.trim() : null;
    }
    if (req.body?.provider !== undefined) {
      patch.provider = String(req.body.provider).trim().toLowerCase() === "discord" ? "discord" : "generic";
    }
    if (req.body?.maxAttempts !== undefined) {
      const maxAttemptsRaw = Number(req.body.maxAttempts);
      if (Number.isFinite(maxAttemptsRaw)) {
        patch.maxAttempts = Math.max(1, Math.min(10, Math.floor(maxAttemptsRaw)));
      }
    }

    const updated = webhookStore?.updateEndpoint(id, patch) ?? null;
    if (!updated) {
      res.status(404).json({ error: "Webhook endpoint not found" });
      return;
    }
    res.json({
      data: {
        ...updated,
        secret: undefined,
        hasSecret: Boolean(updated.secret),
      },
    });
  });

  router.get("/deliveries", context.guards.permission("webhooks:list"), (req, res) => {
    const endpointId = typeof req.query.endpointId === "string" ? req.query.endpointId : undefined;
    const limitRaw = Number(typeof req.query.limit === "string" ? req.query.limit : "100");
    const limit = Number.isFinite(limitRaw) ? limitRaw : 100;
    const data = webhookStore?.listDeliveries({ endpointId, limit }) ?? [];
    res.json({ data });
  });

  router.delete("/endpoints/:id", context.guards.permission("webhooks:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ error: "Endpoint id is required" });
      return;
    }
    const endpoint = webhookStore?.findEndpointById(id) ?? null;
    if (!endpoint) {
      res.status(404).json({ error: "Webhook endpoint not found" });
      return;
    }
    webhookStore?.deleteEndpoint(id);
    res.json({ ok: true, data: { id, deleted: true } });
  });

  router.post("/test", context.guards.permission("webhooks:update"), (req, res) => {
    const endpointId = String(req.body?.endpointId ?? "").trim();
    if (!endpointId) {
      res.status(400).json({ error: "endpointId is required" });
      return;
    }
    const endpoint = webhookStore?.findEndpointById(endpointId) ?? null;
    if (!endpoint) {
      res.status(404).json({ error: "Webhook endpoint not found" });
      return;
    }
    if (!webhookDispatcher) {
      res.status(500).json({ error: "Webhook dispatcher is not initialized" });
      return;
    }

    const event: WebhookEventPayload = {
      id: `evt_${crypto.randomUUID()}`,
      event: "webhook.test",
      timestamp: new Date().toISOString(),
      actor: {
        id: null,
        email: null,
        role: null,
      },
      target: {
        userId: null,
        email: null,
      },
      source: {
        ip: "",
        correlationId: String(req.header("x-correlation-id") ?? ""),
        traceId: String(req.header("x-trace-id") ?? ""),
      },
      data: {
        message: "This is a webhook test event",
      },
    };
    const deliveryId = webhookDispatcher.dispatchEndpoint(endpoint, event);
    res.json({ ok: true, deliveryId });
  });

  return router;
};

export const webhooksApiPlugin: ApiPluginDefinition = {
  id: "custom-webhooks",
  mountPath: "/plugin/webhooks",
  register: (app, context) => {
    app.use("/plugin/webhooks", buildWebhooksRouter(context));
  },
};
