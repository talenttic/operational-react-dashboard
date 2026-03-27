import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type CredentialStatus = "healthy" | "expiring_soon" | "expired" | "stale_rotation";

type CredentialInventoryItem = {
  id: string;
  name: string;
  provider: string;
  owner: string;
  expiresAt: string | null;
  lastRotatedAt: string | null;
  rotationIntervalDays: number;
  status: CredentialStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

type CredentialsHealthResponse = {
  summary: {
    total: number;
    healthy: number;
    expiringSoon: number;
    expired: number;
    staleRotation: number;
  };
  items: CredentialInventoryItem[];
};

class CredentialsHealthStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS credential_inventory (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        provider TEXT NOT NULL,
        owner TEXT NOT NULL,
        expires_at TEXT,
        last_rotated_at TEXT,
        rotation_interval_days INTEGER NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_credential_inventory_provider ON credential_inventory(provider);
      CREATE INDEX IF NOT EXISTS idx_credential_inventory_expires_at ON credential_inventory(expires_at);
    `);
  }

  private computeStatus(item: {
    expiresAt: string | null;
    lastRotatedAt: string | null;
    rotationIntervalDays: number;
  }): CredentialStatus {
    const now = Date.now();
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

    if (item.expiresAt) {
      const expiresAtMs = Date.parse(item.expiresAt);
      if (!Number.isNaN(expiresAtMs)) {
        if (expiresAtMs < now) {
          return "expired";
        }
        if (expiresAtMs <= now + sevenDaysMs) {
          return "expiring_soon";
        }
      }
    }

    if (item.lastRotatedAt) {
      const rotatedAtMs = Date.parse(item.lastRotatedAt);
      if (!Number.isNaN(rotatedAtMs)) {
        const maxAgeMs = Math.max(1, item.rotationIntervalDays) * 24 * 60 * 60 * 1000;
        if (rotatedAtMs + maxAgeMs < now) {
          return "stale_rotation";
        }
      }
    }

    return "healthy";
  }

  private mapItem(row: {
    id: string;
    name: string;
    provider: string;
    owner: string;
    expiresAt: string | null;
    lastRotatedAt: string | null;
    rotationIntervalDays: number;
    notes: string | null;
    createdAt: string;
    updatedAt: string;
  }): CredentialInventoryItem {
    return {
      id: row.id,
      name: row.name,
      provider: row.provider,
      owner: row.owner,
      expiresAt: row.expiresAt,
      lastRotatedAt: row.lastRotatedAt,
      rotationIntervalDays: Number(row.rotationIntervalDays),
      status: this.computeStatus({
        expiresAt: row.expiresAt,
        lastRotatedAt: row.lastRotatedAt,
        rotationIntervalDays: Number(row.rotationIntervalDays),
      }),
      notes: row.notes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  listItems(): CredentialInventoryItem[] {
    const rows = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            provider,
            owner,
            expires_at AS expiresAt,
            last_rotated_at AS lastRotatedAt,
            rotation_interval_days AS rotationIntervalDays,
            notes,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM credential_inventory
          ORDER BY provider, name
        `,
      )
      .all() as Array<{
      id: string;
      name: string;
      provider: string;
      owner: string;
      expiresAt: string | null;
      lastRotatedAt: string | null;
      rotationIntervalDays: number;
      notes: string | null;
      createdAt: string;
      updatedAt: string;
    }>;

    return rows.map((row) => this.mapItem(row));
  }

  getHealth(): CredentialsHealthResponse {
    const items = this.listItems();
    const summary = {
      total: items.length,
      healthy: items.filter((item) => item.status === "healthy").length,
      expiringSoon: items.filter((item) => item.status === "expiring_soon").length,
      expired: items.filter((item) => item.status === "expired").length,
      staleRotation: items.filter((item) => item.status === "stale_rotation").length,
    };
    return { summary, items };
  }

  createItem(input: {
    name: string;
    provider: string;
    owner: string;
    expiresAt: string | null;
    lastRotatedAt: string | null;
    rotationIntervalDays: number;
    notes: string | null;
  }): CredentialInventoryItem {
    const now = new Date().toISOString();
    const id = `cred_${randomUUID()}`;

    this.db
      .prepare(
        `
          INSERT INTO credential_inventory (
            id, name, provider, owner, expires_at, last_rotated_at,
            rotation_interval_days, notes, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        input.name,
        input.provider,
        input.owner,
        input.expiresAt,
        input.lastRotatedAt,
        input.rotationIntervalDays,
        input.notes,
        now,
        now,
      );

    return this.listItems().find((item) => item.id === id) as CredentialInventoryItem;
  }

  updateItem(
    id: string,
    input: Partial<{
      name: string;
      owner: string;
      expiresAt: string | null;
      lastRotatedAt: string | null;
      rotationIntervalDays: number;
      notes: string | null;
    }>,
  ): CredentialInventoryItem | null {
    const existing = this.db
      .prepare(
        `
          SELECT id FROM credential_inventory WHERE id = ?
        `,
      )
      .get(id) as { id: string } | undefined;
    if (!existing) {
      return null;
    }

    const current = this.listItems().find((item) => item.id === id);
    if (!current) {
      return null;
    }

    const next = {
      name: input.name ?? current.name,
      owner: input.owner ?? current.owner,
      expiresAt: input.expiresAt !== undefined ? input.expiresAt : current.expiresAt,
      lastRotatedAt:
        input.lastRotatedAt !== undefined ? input.lastRotatedAt : current.lastRotatedAt,
      rotationIntervalDays:
        input.rotationIntervalDays !== undefined ? input.rotationIntervalDays : current.rotationIntervalDays,
      notes: input.notes !== undefined ? input.notes : current.notes,
      updatedAt: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
          UPDATE credential_inventory
          SET name = ?, owner = ?, expires_at = ?, last_rotated_at = ?, rotation_interval_days = ?, notes = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(
        next.name,
        next.owner,
        next.expiresAt,
        next.lastRotatedAt,
        next.rotationIntervalDays,
        next.notes,
        next.updatedAt,
        id,
      );

    return this.listItems().find((item) => item.id === id) ?? null;
  }
}

const storesByPath = new Map<string, CredentialsHealthStore>();

const getStore = (sqlitePath: string): CredentialsHealthStore => {
  const existing = storesByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new CredentialsHealthStore(sqlitePath);
  storesByPath.set(sqlitePath, created);
  return created;
};

const parseNullableIso = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return null;
  }
  return new Date(parsed).toISOString();
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/health", context.guards.permission("credentials:list"), (_req, res) => {
    res.json({ data: store.getHealth() });
  });

  router.post("/items", context.guards.permission("credentials:update"), (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const provider = typeof req.body?.provider === "string" ? req.body.provider.trim() : "";
    const owner = typeof req.body?.owner === "string" ? req.body.owner.trim() : "";
    const rotationIntervalRaw = Number(req.body?.rotationIntervalDays);
    const rotationIntervalDays = Number.isFinite(rotationIntervalRaw)
      ? Math.min(Math.max(Math.floor(rotationIntervalRaw), 1), 3650)
      : 90;

    if (!name || !provider || !owner) {
      res.status(400).json({ ok: false, error: "name, provider, and owner are required" });
      return;
    }

    const created = store.createItem({
      name,
      provider,
      owner,
      expiresAt: parseNullableIso(req.body?.expiresAt),
      lastRotatedAt: parseNullableIso(req.body?.lastRotatedAt),
      rotationIntervalDays,
      notes: typeof req.body?.notes === "string" ? req.body.notes.trim() || null : null,
    });

    res.status(201).json({ ok: true, data: created });
  });

  router.put("/items/:id", context.guards.permission("credentials:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Credential id is required" });
      return;
    }

    const rotationIntervalRaw = req.body?.rotationIntervalDays;
    const rotationIntervalDays =
      rotationIntervalRaw === undefined
        ? undefined
        : Number.isFinite(Number(rotationIntervalRaw))
          ? Math.min(Math.max(Math.floor(Number(rotationIntervalRaw)), 1), 3650)
          : undefined;

    const updated = store.updateItem(id, {
      name: typeof req.body?.name === "string" ? req.body.name.trim() : undefined,
      owner: typeof req.body?.owner === "string" ? req.body.owner.trim() : undefined,
      expiresAt: req.body?.expiresAt !== undefined ? parseNullableIso(req.body.expiresAt) : undefined,
      lastRotatedAt:
        req.body?.lastRotatedAt !== undefined ? parseNullableIso(req.body.lastRotatedAt) : undefined,
      rotationIntervalDays,
      notes:
        req.body?.notes !== undefined
          ? typeof req.body.notes === "string"
            ? req.body.notes.trim() || null
            : null
          : undefined,
    });

    if (!updated) {
      res.status(404).json({ ok: false, error: "Credential item not found" });
      return;
    }

    res.json({ ok: true, data: updated });
  });

  return router;
};

export const credentialsHealthApiPlugin: ApiPluginDefinition = {
  id: "credentials-health",
  mountPath: "/plugin/credentials",
  register: (app, context) => {
    app.use("/plugin/credentials", buildRouter(context));
  },
};
