import { AccessControlProvider } from "@refinedev/core";
import { clearSession, getSession } from "../auth/session";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";

let permissionCache: { userId: string; permissions: string[]; roles: string[]; fetchedAt: number } | null = null;
const PERMISSION_CACHE_TTL_MS = 15_000;

const asBoolean = (value: string | boolean | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  if (typeof value === "boolean") {
    return value;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const assumeAdminInE2E = asBoolean(
  (import.meta as ImportMeta & { env?: Record<string, string | boolean | undefined> }).env?.VITE_E2E_ASSUME_ADMIN,
  false,
);

export const resetAccessControlCacheForTests = (): void => {
  permissionCache = null;
};

const fetchPermissions = async (userId: string): Promise<string[]> => {
  if (assumeAdminInE2E) {
    const permissions = ["*"];
    permissionCache = { userId, permissions, roles: ["admin"], fetchedAt: Date.now() };
    return permissions;
  }
  const now = Date.now();
  if (
    permissionCache &&
    permissionCache.userId === userId &&
    now - permissionCache.fetchedAt < PERMISSION_CACHE_TTL_MS
  ) {
    return permissionCache.permissions;
  }

  const response = await apiFetch(`${API_URL}/auth/permissions`);

  if (!response.ok) {
    permissionCache = null;
    if (response.status === 401) {
      clearSession();
    }
    return [];
  }

  const json = (await response.json()) as { permissions?: string[]; roles?: string[] };
  const permissions = Array.isArray(json.permissions) ? json.permissions : [];
  const roles = Array.isArray(json.roles) ? json.roles : [];
  permissionCache = { userId, permissions, roles, fetchedAt: now };

  return permissions;
};

const fetchRoles = async (userId: string): Promise<string[]> => {
  const now = Date.now();
  if (
    permissionCache &&
    permissionCache.userId === userId &&
    now - permissionCache.fetchedAt < PERMISSION_CACHE_TTL_MS
  ) {
    return permissionCache.roles;
  }

  await fetchPermissions(userId);
  return permissionCache?.userId === userId ? permissionCache.roles : [];
};

export const accessControlProvider: AccessControlProvider = {
  can: async ({ resource, action, params }) => {
    const session = getSession();
    if (!session) {
      return { can: false };
    }
    const userId = session.user.id;

    const permissionKey = `${resource}:${action}`;
    const permissions = await fetchPermissions(userId);
    const can = permissions.includes("*") || permissions.includes(permissionKey);

    if (!can) {
      return { can: false, reason: `Missing permission: ${permissionKey}` };
    }

    // Optional file-level check when filePath is provided by consumers.
    if (resource === "files" && params?.filePath) {
      const query = new URLSearchParams({ filePath: String(params.filePath) });
      const response = await apiFetch(`${API_URL}/rbac/files/access?${query.toString()}`);

      if (!response.ok) {
        return { can: false, reason: "Unable to verify file permissions" };
      }

      const json = (await response.json()) as {
        data?: Array<{
          subjectType: "user" | "role";
          subjectId: string;
          permission: string;
        }>;
      };

      const grants = Array.isArray(json.data) ? json.data : [];
      const roles = await fetchRoles(userId);
      const fileAllowed = grants.some(
        (grant) =>
          grant.permission === action &&
          ((grant.subjectType === "role" && roles.includes(grant.subjectId)) ||
            (grant.subjectType === "user" && grant.subjectId === userId)),
      );

      if (!fileAllowed) {
        return { can: false, reason: "No matching file grant" };
      }
    }

    return {
      can: true,
    };
  },
};
