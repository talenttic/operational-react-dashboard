import { DatabaseSync } from "node:sqlite";

export interface RbacRole {
  id: string;
  name: string;
  description: string;
}

export interface RbacPermission {
  id: string;
  key: string;
  resource: string;
  action: string;
  description: string;
}

export interface FileGrant {
  id: string;
  filePath: string;
  subjectType: "user" | "role";
  subjectId: string;
  permission: string;
}

const roleSeeds: Array<Pick<RbacRole, "id" | "name" | "description">> = [
  { id: "role_admin", name: "admin", description: "Full administrative access" },
  { id: "role_user", name: "user", description: "Standard user access" },
  { id: "role_viewer", name: "viewer", description: "Read-only access" },
];

const permissionSeedKeys = [
  "dashboard:list",
  "workflows:list",
  "workflows:create",
  "logs:list",
  "logs.settings:update",
  "logs.exports:list",
  "settings:list",
  "settings:update",
  "admin:list",
  "users:list",
  "users:create",
  "users:update",
  "users:delete",
  "auth.sessions:list",
  "auth.sessions:update",
  "audit.activity:list",
  "webhooks:list",
  "webhooks:update",
  "plugins:list",
  "plugins:update",
  "notifications:list",
  "notifications:update",
  "notifications:test",
  "approvals:list",
  "approvals:read",
  "approvals:create",
  "approvals:update",
  "approvals:request",
  "approvals:decide",
  "retention:list",
  "retention:update",
  "retention:run",
  "integrations:list",
  "integrations:update",
  "integrations:test",
  "db.connectors:list",
  "db.connectors:create",
  "db.connectors:update",
  "db.connectors:delete",
  "db.connectors:test",
  "db.explorer:list",
  "db.explorer:read",
  "db.explorer:create",
  "db.explorer:update",
  "db.explorer:delete",
  "apigw:list",
  "apigw:read",
  "apigw:create",
  "apigw:update",
  "apigw:delete",
  "apigw:publish",
  "apigw:test",
  "interop:list",
  "interop:read",
  "interop:dispatch",
  "interop:retry",
  "interop:replay",
  "interop:admin",
  "credentials:list",
  "credentials:update",
  "compliance:list",
  "compliance:export",
  "tenancy:list",
  "tenancy:update",
  "changes:list",
  "changes:create",
  "changes:submit",
  "changes:deploy",
  "cronjobs:list",
  "cronjobs:create",
  "cronjobs:update",
  "cronjobs:run",
  "queues:list",
  "queues:pause",
  "queues:retry",
  "policies:list",
  "policies:read",
  "policies:create",
  "policies:update",
  "policies:evaluate",
  "aiworkflows:list",
  "aiworkflows:create",
  "aiworkflows:replay",
  "aiworkflows:dispatch",
  "aiworkflows:update",
  "rag:list",
  "rag:query",
  "rag:index",
  "rag:update",
  "campaign:list",
  "campaign:create",
  "campaign:update",
  "discovery:list",
  "discovery:read",
  "discovery:create",
  "discovery:update",
  "discovery:delete",
  "discovery:comment",
  "discovery:invite",
  "pdf:render",
  "pdf:read",
  "qa:list",
  "qa:execute",
  "qa:evidence",
  "qa:generate",
  "qa:run-ai",
  "qa:admin",
  "incidents:list",
  "incidents:read",
  "incidents:create",
  "incidents:update",
  "incidents:assign",
  "incidents:resolve",
  "incidents:comment",
  "email.settings:list",
  "email.settings:update",
  "email:send",
  "rbac.roles:list",
  "rbac.roles:create",
  "rbac.roles:update",
  "rbac.roles:delete",
  "rbac.permissions:list",
  "rbac.permissions:update",
  "rbac.assignments:update",
  "files:list",
  "files:read",
  "files:create",
  "files:update",
  "files:delete",
  "files:share",
] as const;

const splitPermissionKey = (key: string): { resource: string; action: string } => {
  const [resource, action] = key.split(":");
  return {
    resource: resource ?? "unknown",
    action: action ?? "unknown",
  };
};

export class SqliteRbacStore {
  private readonly db: DatabaseSync;

  constructor(filePath: string) {
    this.db = new DatabaseSync(filePath);
    this.db.exec("PRAGMA busy_timeout = 5000;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS roles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS permissions (
        id TEXT PRIMARY KEY,
        key TEXT NOT NULL UNIQUE,
        resource TEXT NOT NULL,
        action TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS role_permissions (
        role_id TEXT NOT NULL,
        permission_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (role_id, permission_id),
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
        FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS user_roles (
        user_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (user_id, role_id),
        FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
      );

      CREATE TABLE IF NOT EXISTS file_permissions (
        id TEXT PRIMARY KEY,
        file_path TEXT NOT NULL,
        subject_type TEXT NOT NULL CHECK(subject_type IN ('user', 'role')),
        subject_id TEXT NOT NULL,
        permission TEXT NOT NULL,
        created_at TEXT NOT NULL
      );
    `);

    this.seedDefaults();
    this.assertBaselineIntegrity();
  }

  private seedDefaults() {
    const now = new Date().toISOString();

    for (const role of roleSeeds) {
      this.db
        .prepare(
          `
            INSERT INTO roles (id, name, description, created_at)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
              name = excluded.name,
              description = excluded.description
          `,
        )
        .run(role.id, role.name, role.description, now);
    }

    for (const key of permissionSeedKeys) {
      const { resource, action } = splitPermissionKey(key);
      const id = `perm_${resource.replace(/[^a-z0-9]+/gi, "_")}_${action.replace(/[^a-z0-9]+/gi, "_")}`;
      this.db
        .prepare(
          `
            INSERT INTO permissions (id, key, resource, action, description, created_at)
            VALUES (?, ?, ?, ?, '', ?)
            ON CONFLICT(id) DO UPDATE SET
              key = excluded.key,
              resource = excluded.resource,
              action = excluded.action
          `,
        )
        .run(id, key, resource, action, now);
    }

    const allPermissions = this.getPermissions();
    const adminRoleId = "role_admin";
    const userRoleId = "role_user";
    const viewerRoleId = "role_viewer";

    const userAllowed = new Set(["dashboard:list", "workflows:list", "logs:list", "settings:list"]);
    const viewerAllowed = new Set(["dashboard:list", "workflows:list", "logs:list"]);

    for (const permission of allPermissions) {
      this.linkRolePermission(adminRoleId, permission.id);

      if (userAllowed.has(permission.key)) {
        this.linkRolePermission(userRoleId, permission.id);
      }

      if (viewerAllowed.has(permission.key)) {
        this.linkRolePermission(viewerRoleId, permission.id);
      }
    }
  }

  private linkRolePermission(roleId: string, permissionId: string) {
    this.db
      .prepare(
        `
          INSERT INTO role_permissions (role_id, permission_id, created_at)
          VALUES (?, ?, ?)
          ON CONFLICT(role_id, permission_id) DO NOTHING
        `,
      )
      .run(roleId, permissionId, new Date().toISOString());
  }

  private assertBaselineIntegrity() {
    const roleNames = new Set(this.getRoles().map((role) => role.name));
    for (const requiredRole of ["admin", "user", "viewer"]) {
      if (!roleNames.has(requiredRole)) {
        throw new Error(`RBAC bootstrap failed: missing required role '${requiredRole}'`);
      }
    }

    const permissionKeys = new Set(this.getPermissions().map((permission) => permission.key));
    for (const key of permissionSeedKeys) {
      if (!permissionKeys.has(key)) {
        throw new Error(`RBAC bootstrap failed: missing required permission '${key}'`);
      }
    }

    const adminRole = this.getRoles().find((role) => role.name === "admin");
    if (!adminRole) {
      throw new Error("RBAC bootstrap failed: admin role not found");
    }

    const adminPermissionKeys = new Set(this.getRolePermissionKeys(adminRole.id));
    for (const key of permissionSeedKeys) {
      if (!adminPermissionKeys.has(key)) {
        throw new Error(`RBAC bootstrap failed: admin role missing permission '${key}'`);
      }
    }
  }

  getRoles(): RbacRole[] {
    return this.db
      .prepare("SELECT id, name, description FROM roles ORDER BY name")
      .all() as unknown as RbacRole[];
  }

  createRole(input: { name: string; description?: string }): RbacRole {
    const id = `role_${crypto.randomUUID()}`;
    const row = {
      id,
      name: input.name.trim().toLowerCase(),
      description: input.description?.trim() ?? "",
    };

    this.db
      .prepare(
        `
          INSERT INTO roles (id, name, description, created_at)
          VALUES (?, ?, ?, ?)
        `,
      )
      .run(row.id, row.name, row.description, new Date().toISOString());

    return row;
  }

  updateRole(id: string, input: { name?: string; description?: string }): RbacRole | null {
    const existing = this.db
      .prepare("SELECT id, name, description FROM roles WHERE id = ?")
      .get(id) as RbacRole | undefined;

    if (!existing) {
      return null;
    }

    const next = {
      ...existing,
      name: input.name ? input.name.trim().toLowerCase() : existing.name,
      description: input.description !== undefined ? input.description.trim() : existing.description,
    };

    this.db
      .prepare("UPDATE roles SET name = ?, description = ? WHERE id = ?")
      .run(next.name, next.description, id);

    return next;
  }

  deleteRole(id: string): boolean {
    const result = this.db.prepare("DELETE FROM roles WHERE id = ?").run(id);
    return result.changes > 0;
  }

  getPermissions(): RbacPermission[] {
    return this.db
      .prepare("SELECT id, key, resource, action, description FROM permissions ORDER BY key")
      .all() as unknown as RbacPermission[];
  }

  getRolePermissionKeys(roleId: string): string[] {
    const rows = this.db
      .prepare(
        `
          SELECT p.key AS key
          FROM role_permissions rp
          INNER JOIN permissions p ON p.id = rp.permission_id
          WHERE rp.role_id = ?
          ORDER BY p.key
        `,
      )
      .all(roleId) as Array<{ key: string }>;

    return rows.map((row) => row.key);
  }

  setRolePermissionsByKeys(roleId: string, keys: string[]) {
    this.db.prepare("DELETE FROM role_permissions WHERE role_id = ?").run(roleId);

    for (const key of keys) {
      const permission = this.db
        .prepare("SELECT id FROM permissions WHERE key = ?")
        .get(key) as { id: string } | undefined;

      if (!permission) {
        continue;
      }

      this.linkRolePermission(roleId, permission.id);
    }
  }

  getUserRoleNames(userId: string): string[] {
    const rows = this.db
      .prepare(
        `
          SELECT r.name AS name
          FROM user_roles ur
          INNER JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = ?
          ORDER BY r.name
        `,
      )
      .all(userId) as Array<{ name: string }>;

    return rows.map((row) => row.name);
  }

  setUserRolesByName(userId: string, roleNames: string[]) {
    this.db.prepare("DELETE FROM user_roles WHERE user_id = ?").run(userId);

    for (const roleName of roleNames) {
      const role = this.db
        .prepare("SELECT id FROM roles WHERE name = ?")
        .get(roleName.trim().toLowerCase()) as { id: string } | undefined;

      if (!role) {
        continue;
      }

      this.db
        .prepare(
          `
            INSERT INTO user_roles (user_id, role_id, created_at)
            VALUES (?, ?, ?)
            ON CONFLICT(user_id, role_id) DO NOTHING
          `,
        )
        .run(userId, role.id, new Date().toISOString());
    }
  }

  clearUserRoles(userId: string) {
    this.db.prepare("DELETE FROM user_roles WHERE user_id = ?").run(userId);
  }

  ensureUserRole(userId: string, roleName: string) {
    const normalized = roleName.trim().toLowerCase();
    const role = this.db
      .prepare("SELECT id FROM roles WHERE name = ?")
      .get(normalized) as { id: string } | undefined;

    if (!role) {
      return;
    }

    this.db
      .prepare(
        `
          INSERT INTO user_roles (user_id, role_id, created_at)
          VALUES (?, ?, ?)
          ON CONFLICT(user_id, role_id) DO NOTHING
        `,
      )
      .run(userId, role.id, new Date().toISOString());
  }

  getUserEffectivePermissionKeys(userId: string): string[] {
    const rows = this.db
      .prepare(
        `
          SELECT DISTINCT p.key AS key
          FROM user_roles ur
          INNER JOIN role_permissions rp ON rp.role_id = ur.role_id
          INNER JOIN permissions p ON p.id = rp.permission_id
          WHERE ur.user_id = ?
          ORDER BY p.key
        `,
      )
      .all(userId) as Array<{ key: string }>;

    return rows.map((row) => row.key);
  }

  listFilePermissions(filePath?: string): FileGrant[] {
    if (filePath) {
      return this.db
        .prepare(
          "SELECT id, file_path AS filePath, subject_type AS subjectType, subject_id AS subjectId, permission FROM file_permissions WHERE file_path = ? ORDER BY created_at DESC",
        )
        .all(filePath) as unknown as FileGrant[];
    }

    return this.db
      .prepare(
        "SELECT id, file_path AS filePath, subject_type AS subjectType, subject_id AS subjectId, permission FROM file_permissions ORDER BY created_at DESC LIMIT 500",
      )
      .all() as unknown as FileGrant[];
  }

  upsertFilePermission(input: {
    filePath: string;
    subjectType: "user" | "role";
    subjectId: string;
    permission: string;
  }): FileGrant {
    const row = {
      id: `fg_${crypto.randomUUID()}`,
      filePath: input.filePath,
      subjectType: input.subjectType,
      subjectId: input.subjectId,
      permission: input.permission,
    };

    this.db
      .prepare(
        `
          INSERT INTO file_permissions (id, file_path, subject_type, subject_id, permission, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `,
      )
      .run(
        row.id,
        row.filePath,
        row.subjectType,
        row.subjectId,
        row.permission,
        new Date().toISOString(),
      );

    return row;
  }
}
