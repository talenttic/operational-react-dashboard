import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type TenantStatus = "active" | "inactive";
type TenantEnvironmentType = "dev" | "staging" | "production";

type Tenant = {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  createdAt: string;
  updatedAt: string;
};

type TenantEnvironment = {
  id: string;
  tenantId: string;
  tenantName: string;
  name: string;
  environmentType: TenantEnvironmentType;
  region: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
};

class TenancyStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS tenants (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        slug TEXT NOT NULL UNIQUE,
        status TEXT NOT NULL CHECK(status IN ('active', 'inactive')),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS tenant_environments (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        name TEXT NOT NULL,
        environment_type TEXT NOT NULL CHECK(environment_type IN ('dev', 'staging', 'production')),
        region TEXT NOT NULL,
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS tenant_memberships (
        id TEXT PRIMARY KEY,
        tenant_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        membership_role TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(tenant_id, user_id),
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_tenants_status ON tenants(status);
      CREATE INDEX IF NOT EXISTS idx_tenant_environments_tenant ON tenant_environments(tenant_id, environment_type);
      CREATE INDEX IF NOT EXISTS idx_tenant_memberships_tenant ON tenant_memberships(tenant_id, user_id);
    `);

    this.seedDefaults();
  }

  private seedDefaults() {
    const now = new Date().toISOString();
    const defaultTenantId = "tenant_default";

    this.db
      .prepare(
        `
          INSERT INTO tenants (id, name, slug, status, created_at, updated_at)
          VALUES (?, ?, ?, 'active', ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            name = excluded.name,
            slug = excluded.slug,
            updated_at = excluded.updated_at
        `,
      )
      .run(defaultTenantId, "Default Tenant", "default", now, now);

    const ensureEnvironment = (
      id: string,
      name: string,
      environmentType: TenantEnvironmentType,
      region: string,
      isDefault: boolean,
    ) => {
      this.db
        .prepare(
          `
            INSERT INTO tenant_environments (
              id, tenant_id, name, environment_type, region, is_default, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name = excluded.name,
              environment_type = excluded.environment_type,
              region = excluded.region,
              is_default = excluded.is_default,
              updated_at = excluded.updated_at
          `,
        )
        .run(id, defaultTenantId, name, environmentType, region, isDefault ? 1 : 0, now, now);
    };

    ensureEnvironment("tenant_env_default_prod", "Default Production", "production", "us-east-1", true);
    ensureEnvironment("tenant_env_default_staging", "Default Staging", "staging", "us-east-1", false);
  }

  listTenants(status?: TenantStatus): Tenant[] {
    if (status) {
      return this.db
        .prepare(
          `
            SELECT
              id,
              name,
              slug,
              status,
              created_at AS createdAt,
              updated_at AS updatedAt
            FROM tenants
            WHERE status = ?
            ORDER BY created_at DESC
          `,
        )
        .all(status) as Tenant[];
    }

    return this.db
      .prepare(
        `
          SELECT
            id,
            name,
            slug,
            status,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM tenants
          ORDER BY created_at DESC
        `,
      )
      .all() as Tenant[];
  }

  createTenant(input: { name: string; slug: string; status: TenantStatus }): Tenant {
    const now = new Date().toISOString();
    const created: Tenant = {
      id: `tenant_${randomUUID()}`,
      name: input.name,
      slug: input.slug,
      status: input.status,
      createdAt: now,
      updatedAt: now,
    };

    this.db
      .prepare(
        `
          INSERT INTO tenants (id, name, slug, status, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(created.id, created.name, created.slug, created.status, created.createdAt, created.updatedAt);

    return created;
  }

  updateTenant(
    id: string,
    updates: Partial<Pick<Tenant, "name" | "slug" | "status">>,
  ): Tenant | null {
    const current = this.db
      .prepare(
        `
          SELECT
            id,
            name,
            slug,
            status,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM tenants
          WHERE id = ?
        `,
      )
      .get(id) as Tenant | undefined;

    if (!current) {
      return null;
    }

    const next: Tenant = {
      ...current,
      name: updates.name ?? current.name,
      slug: updates.slug ?? current.slug,
      status: updates.status ?? current.status,
      updatedAt: new Date().toISOString(),
    };

    this.db
      .prepare(
        `
          UPDATE tenants
          SET name = ?, slug = ?, status = ?, updated_at = ?
          WHERE id = ?
        `,
      )
      .run(next.name, next.slug, next.status, next.updatedAt, id);

    return next;
  }

  listEnvironments(tenantId?: string): TenantEnvironment[] {
    if (tenantId) {
      return this.db
        .prepare(
          `
            SELECT
              e.id,
              e.tenant_id AS tenantId,
              t.name AS tenantName,
              e.name,
              e.environment_type AS environmentType,
              e.region,
              e.is_default AS isDefault,
              e.created_at AS createdAt,
              e.updated_at AS updatedAt
            FROM tenant_environments e
            INNER JOIN tenants t ON t.id = e.tenant_id
            WHERE e.tenant_id = ?
            ORDER BY e.environment_type ASC, e.name ASC
          `,
        )
        .all(tenantId)
        .map((row) => ({
          ...(row as Omit<TenantEnvironment, "isDefault"> & { isDefault: number }),
          isDefault: Number((row as { isDefault: number }).isDefault) === 1,
        }));
    }

    return this.db
      .prepare(
        `
          SELECT
            e.id,
            e.tenant_id AS tenantId,
            t.name AS tenantName,
            e.name,
            e.environment_type AS environmentType,
            e.region,
            e.is_default AS isDefault,
            e.created_at AS createdAt,
            e.updated_at AS updatedAt
          FROM tenant_environments e
          INNER JOIN tenants t ON t.id = e.tenant_id
          ORDER BY t.name ASC, e.environment_type ASC, e.name ASC
        `,
      )
      .all()
      .map((row) => ({
        ...(row as Omit<TenantEnvironment, "isDefault"> & { isDefault: number }),
        isDefault: Number((row as { isDefault: number }).isDefault) === 1,
      }));
  }
}

const storeByPath = new Map<string, TenancyStore>();

const getStore = (sqlitePath: string): TenancyStore => {
  const existing = storeByPath.get(sqlitePath);
  if (existing) {
    return existing;
  }
  const created = new TenancyStore(sqlitePath);
  storeByPath.set(sqlitePath, created);
  return created;
};

const isTenantStatus = (value: unknown): value is TenantStatus =>
  value === "active" || value === "inactive";

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const store = getStore(context.sqlitePath);

  router.get("/tenants", context.guards.permission("tenancy:list"), (req, res) => {
    const statusRaw = typeof req.query.status === "string" ? req.query.status.trim() : "";
    const status = isTenantStatus(statusRaw) ? statusRaw : undefined;
    const data = store.listTenants(status);
    res.json({ data });
  });

  router.post("/tenants", context.guards.permission("tenancy:update"), (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const slug = typeof req.body?.slug === "string" ? req.body.slug.trim() : "";
    const statusRaw = typeof req.body?.status === "string" ? req.body.status.trim() : "active";
    const status: TenantStatus = isTenantStatus(statusRaw) ? statusRaw : "active";

    if (!name || !slug) {
      res.status(400).json({ ok: false, error: "name and slug are required" });
      return;
    }

    try {
      const created = store.createTenant({ name, slug, status });
      res.status(201).json({ ok: true, data: created });
    } catch {
      res.status(409).json({ ok: false, error: "Tenant slug must be unique" });
    }
  });

  router.put("/tenants/:id", context.guards.permission("tenancy:update"), (req, res) => {
    const id = String(req.params.id ?? "").trim();
    if (!id) {
      res.status(400).json({ ok: false, error: "Tenant id is required" });
      return;
    }

    const name = typeof req.body?.name === "string" ? req.body.name.trim() : undefined;
    const slug = typeof req.body?.slug === "string" ? req.body.slug.trim() : undefined;
    const statusRaw = typeof req.body?.status === "string" ? req.body.status.trim() : undefined;
    const status = statusRaw && isTenantStatus(statusRaw) ? statusRaw : undefined;

    if (!name && !slug && !status) {
      res.status(400).json({ ok: false, error: "At least one field (name, slug, status) is required" });
      return;
    }

    try {
      const updated = store.updateTenant(id, { name, slug, status });
      if (!updated) {
        res.status(404).json({ ok: false, error: "Tenant not found" });
        return;
      }
      res.json({ ok: true, data: updated });
    } catch {
      res.status(409).json({ ok: false, error: "Tenant slug must be unique" });
    }
  });

  router.get("/environments", context.guards.permission("tenancy:list"), (req, res) => {
    const tenantId = typeof req.query.tenantId === "string" ? req.query.tenantId.trim() : undefined;
    const data = store.listEnvironments(tenantId || undefined);
    res.json({ data });
  });

  return router;
};

export const tenancyApiPlugin: ApiPluginDefinition = {
  id: "tenancy-management",
  mountPath: "/plugin/tenancy",
  register: (app, context) => {
    app.use("/plugin/tenancy", buildRouter(context));
  },
};
