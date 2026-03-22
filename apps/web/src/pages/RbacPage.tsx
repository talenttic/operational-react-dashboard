import { useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { NavLink, useLocation } from "react-router-dom";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

interface RbacRole {
  id: string;
  name: string;
  description: string;
}

interface RbacPermission {
  id: string;
  key: string;
  resource: string;
  action: string;
  description: string;
}

interface FileGrant {
  id: string;
  filePath: string;
  subjectType: "user" | "role";
  subjectId: string;
  permission: string;
}

type RbacSection = "roles" | "users" | "files";

const buttonClass =
  "rounded-2xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
const primaryButtonClass =
  "rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50";
const inputClass =
  "w-full rounded-xl border-surface-200 bg-white text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white";

const readError = async (response: Response): Promise<string> => {
  const fallback = `${response.status} ${response.statusText}`.trim();
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  return body.error ?? fallback;
};

const parseSectionFromPath = (pathname: string): RbacSection => {
  if (pathname.endsWith("/users")) {
    return "users";
  }
  if (pathname.endsWith("/files")) {
    return "files";
  }
  return "roles";
};

export const RbacPage = () => {
  const location = useLocation();
  const [roles, setRoles] = useState<RbacRole[]>([]);
  const [permissions, setPermissions] = useState<RbacPermission[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>("");
  const [selectedPermissionKeys, setSelectedPermissionKeys] = useState<string[]>([]);
  const [permissionSearch, setPermissionSearch] = useState("");

  const [fileGrants, setFileGrants] = useState<FileGrant[]>([]);
  const [userRoles, setUserRoles] = useState<string[]>([]);

  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDescription, setNewRoleDescription] = useState("");
  const [editRoleName, setEditRoleName] = useState("");
  const [editRoleDescription, setEditRoleDescription] = useState("");

  const [targetUserId, setTargetUserId] = useState("local-admin");
  const [fileFilterPath, setFileFilterPath] = useState("");
  const [grantFilePath, setGrantFilePath] = useState("");
  const [grantSubjectType, setGrantSubjectType] = useState<"role" | "user">("role");
  const [grantSubjectId, setGrantSubjectId] = useState("");
  const [grantPermission, setGrantPermission] = useState("read");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const { data: canCreateRole } = useCan({ resource: "rbac.roles", action: "create" });
  const { data: canUpdateRole } = useCan({ resource: "rbac.roles", action: "update" });
  const { data: canDeleteRole } = useCan({ resource: "rbac.roles", action: "delete" });
  const { data: canUpdatePermissions } = useCan({ resource: "rbac.permissions", action: "update" });
  const { data: canUpdateAssignments } = useCan({ resource: "rbac.assignments", action: "update" });
  const { data: canShareFiles } = useCan({ resource: "files", action: "share" });

  const createRoleDisabled = !canCreateRole?.can;
  const updateRoleDisabled = !canUpdateRole?.can;
  const deleteRoleDisabled = !canDeleteRole?.can;
  const updatePermissionsDisabled = !canUpdatePermissions?.can;
  const updateAssignmentsDisabled = !canUpdateAssignments?.can;
  const saveFileGrantDisabled = !canShareFiles?.can;

  const selectedRole = useMemo(
    () => roles.find((role) => role.id === selectedRoleId) ?? null,
    [roles, selectedRoleId],
  );

  const groupedPermissions = useMemo(() => {
    const query = permissionSearch.trim().toLowerCase();
    const filtered = query
      ? permissions.filter(
          (permission) =>
            permission.key.toLowerCase().includes(query) ||
            permission.resource.toLowerCase().includes(query) ||
            permission.action.toLowerCase().includes(query) ||
            permission.description.toLowerCase().includes(query),
        )
      : permissions;

    const grouped = new Map<string, RbacPermission[]>();
    for (const permission of filtered) {
      const existing = grouped.get(permission.resource) ?? [];
      existing.push(permission);
      grouped.set(permission.resource, existing);
    }

    return Array.from(grouped.entries())
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([resource, items]) => [
        resource,
        [...items].sort((left, right) => left.key.localeCompare(right.key)),
      ] as const);
  }, [permissionSearch, permissions]);

  const activeSection = parseSectionFromPath(location.pathname);
  const sectionBasePath = location.pathname.startsWith("/settings")
    ? "/settings/rbac"
    : "/admin/rbac";

  const runSafely = async (task: () => Promise<void>) => {
    setError("");
    setMessage("");
    try {
      await task();
    } catch (taskError) {
      setError(taskError instanceof Error ? taskError.message : "Action failed");
    }
  };

  const loadRolePermissions = async (roleId: string) => {
    if (!roleId) {
      setSelectedPermissionKeys([]);
      return;
    }

    const response = await apiFetch(`${API_URL}/rbac/roles/${roleId}/permissions`);

    if (!response.ok) {
      throw new Error(await readError(response));
    }

    const payload = (await response.json()) as { data?: string[] };
    setSelectedPermissionKeys(Array.isArray(payload.data) ? payload.data : []);
  };

  const loadRolesAndPermissions = async () => {
    setLoading(true);
    setError("");

    const [rolesResponse, permissionsResponse] = await Promise.all([
      apiFetch(`${API_URL}/rbac/roles`),
      apiFetch(`${API_URL}/rbac/permissions`),
    ]);

    if (!rolesResponse.ok) {
      setLoading(false);
      throw new Error(await readError(rolesResponse));
    }

    if (!permissionsResponse.ok) {
      setLoading(false);
      throw new Error(await readError(permissionsResponse));
    }

    const rolePayload = (await rolesResponse.json()) as { data?: RbacRole[] };
    const permissionPayload = (await permissionsResponse.json()) as { data?: RbacPermission[] };
    const nextRoles = Array.isArray(rolePayload.data) ? rolePayload.data : [];
    const nextPermissions = Array.isArray(permissionPayload.data) ? permissionPayload.data : [];

    setRoles(nextRoles);
    setPermissions(nextPermissions);

    const nextRoleId = selectedRoleId || nextRoles[0]?.id || "";
    setSelectedRoleId(nextRoleId);
    await loadRolePermissions(nextRoleId);
    setLoading(false);
  };

  const loadUserRoles = async () => {
    if (!targetUserId.trim()) {
      throw new Error("User id is required.");
    }

    const response = await apiFetch(`${API_URL}/rbac/users/${encodeURIComponent(targetUserId)}/roles`);

    if (!response.ok) {
      throw new Error(await readError(response));
    }

    const payload = (await response.json()) as { data?: string[] };
    setUserRoles(Array.isArray(payload.data) ? payload.data : []);
  };

  const loadFileGrants = async (filePath?: string) => {
    const query = filePath ? `?filePath=${encodeURIComponent(filePath)}` : "";
    const response = await apiFetch(`${API_URL}/rbac/files/access${query}`);

    if (!response.ok) {
      throw new Error(await readError(response));
    }

    const payload = (await response.json()) as { data?: FileGrant[] };
    setFileGrants(Array.isArray(payload.data) ? payload.data : []);
  };

  useEffect(() => {
    void runSafely(async () => {
      try {
        await Promise.all([loadRolesAndPermissions(), loadUserRoles(), loadFileGrants()]);
      } finally {
        setLoading(false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedRole) {
      setEditRoleName("");
      setEditRoleDescription("");
      return;
    }

    setEditRoleName(selectedRole.name);
    setEditRoleDescription(selectedRole.description);
  }, [selectedRole]);

  const togglePermission = (key: string) => {
    setSelectedPermissionKeys((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key],
    );
  };

  const saveRolePermissions = () =>
    runSafely(async () => {
      if (!selectedRoleId) {
        throw new Error("Select a role first.");
      }

      const response = await apiFetch(`${API_URL}/rbac/roles/${selectedRoleId}/permissions`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ permissions: selectedPermissionKeys }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setMessage(`Permissions saved for ${selectedRole?.name ?? "role"}.`);
    });

  const createRole = () =>
    runSafely(async () => {
      if (!newRoleName.trim()) {
        throw new Error("Role name is required.");
      }

      const response = await apiFetch(`${API_URL}/rbac/roles`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newRoleName, description: newRoleDescription }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setNewRoleName("");
      setNewRoleDescription("");
      await loadRolesAndPermissions();
      setMessage("Role created.");
    });

  const updateRole = () =>
    runSafely(async () => {
      if (!selectedRoleId) {
        throw new Error("Select a role first.");
      }

      const response = await apiFetch(`${API_URL}/rbac/roles/${selectedRoleId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editRoleName, description: editRoleDescription }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      await loadRolesAndPermissions();
      setMessage("Role details updated.");
    });

  const deleteRole = (roleId: string) =>
    runSafely(async () => {
      const response = await apiFetch(`${API_URL}/rbac/roles/${roleId}`, {
        method: "DELETE",
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      if (selectedRoleId === roleId) {
        setSelectedRoleId("");
        setSelectedPermissionKeys([]);
      }

      await loadRolesAndPermissions();
      setMessage("Role deleted.");
    });

  const saveUserRoles = () =>
    runSafely(async () => {
      if (!targetUserId.trim()) {
        throw new Error("User id is required.");
      }

      const response = await apiFetch(`${API_URL}/rbac/users/${encodeURIComponent(targetUserId)}/roles`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roles: userRoles }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      setMessage(`Roles saved for user ${targetUserId}.`);
    });

  const saveFileGrant = () =>
    runSafely(async () => {
      if (!grantFilePath.trim() || !grantSubjectId.trim() || !grantPermission.trim()) {
        throw new Error("File path, subject id, and permission are required.");
      }

      const response = await apiFetch(`${API_URL}/rbac/files/access`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filePath: grantFilePath,
          subjectType: grantSubjectType,
          subjectId: grantSubjectId,
          permission: grantPermission,
        }),
      });

      if (!response.ok) {
        throw new Error(await readError(response));
      }

      await loadFileGrants(fileFilterPath.trim() || undefined);
      setMessage("File access grant saved.");
    });

  const sectionLinkClass = ({ isActive }: { isActive: boolean }) =>
    [
      "rounded-xl px-3 py-2 text-sm font-semibold transition",
      isActive
        ? "bg-brand-500 text-white"
        : "border border-surface-200 bg-white text-ink-700 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200",
    ].join(" ");

  if (loading) {
    return <div className="text-lg text-ink-500 dark:text-slate-300">Loading RBAC workspace...</div>;
  }

  return (
    <div className="space-y-8">
      <SectionHeader
        title="RBAC workspace"
        subtitle="Manage access in focused sections: roles and permissions, user assignments, and file-level grants."
      />

      <div className="flex flex-wrap gap-2">
        <NavLink to={sectionBasePath} end className={sectionLinkClass}>
          Roles & permissions
        </NavLink>
        <NavLink to={`${sectionBasePath}/users`} className={sectionLinkClass}>
          User assignments
        </NavLink>
        <NavLink to={`${sectionBasePath}/files`} className={sectionLinkClass}>
          File access
        </NavLink>
        <NavLink to={`${sectionBasePath}/audit`} className={sectionLinkClass}>
          Audit log
        </NavLink>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <SurfaceCard className="p-4">
          <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Roles</p>
          <p className="mt-2 text-2xl font-bold text-ink-900 dark:text-white">{roles.length}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">Permission keys</p>
          <p className="mt-2 text-2xl font-bold text-ink-900 dark:text-white">{permissions.length}</p>
        </SurfaceCard>
        <SurfaceCard className="p-4">
          <p className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">File grants</p>
          <p className="mt-2 text-2xl font-bold text-ink-900 dark:text-white">{fileGrants.length}</p>
        </SurfaceCard>
      </div>

      {error ? (
        <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </SurfaceCard>
      ) : null}
      {message ? (
        <SurfaceCard className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
          {message}
        </SurfaceCard>
      ) : null}

      {activeSection === "roles" ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
          <SurfaceCard className="space-y-4 p-5">
            <h2 className="text-lg font-bold text-ink-900 dark:text-white">Roles</h2>
            <div className="space-y-2">
              {roles.map((role) => (
                <button
                  key={role.id}
                  type="button"
                  onClick={() =>
                    void runSafely(async () => {
                      setSelectedRoleId(role.id);
                      await loadRolePermissions(role.id);
                    })
                  }
                  className={[
                    "w-full rounded-xl border p-3 text-left",
                    role.id === selectedRoleId
                      ? "border-brand-400 bg-brand-50 dark:border-brand-500/70 dark:bg-brand-900/20"
                      : "border-surface-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/30",
                  ].join(" ")}
                >
                  <p className="text-sm font-semibold text-ink-900 dark:text-white">{role.name}</p>
                  <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">{role.description || "No description"}</p>
                </button>
              ))}
            </div>

            <div className="space-y-2 rounded-xl border border-surface-200 bg-white/60 p-3 dark:border-slate-700 dark:bg-slate-900/30">
              <p className="text-sm font-semibold text-ink-900 dark:text-white">Create role</p>
              <input
                className={inputClass}
                placeholder="Role name (e.g. finance_manager)"
                value={newRoleName}
                onChange={(event) => setNewRoleName(event.target.value)}
                disabled={createRoleDisabled}
              />
              <input
                className={inputClass}
                placeholder="Description"
                value={newRoleDescription}
                onChange={(event) => setNewRoleDescription(event.target.value)}
                disabled={createRoleDisabled}
              />
              <button
                type="button"
                className={primaryButtonClass}
                onClick={() => void createRole()}
                disabled={createRoleDisabled}
                title={canCreateRole?.reason}
              >
                Create role
              </button>
              {createRoleDisabled ? (
                <p className="text-xs text-ink-500 dark:text-slate-400">
                  Read-only: {canCreateRole?.reason ?? "Missing permission: rbac.roles:create"}
                </p>
              ) : null}
            </div>
          </SurfaceCard>

          <SurfaceCard className="space-y-5 p-5">
            <h2 className="text-lg font-bold text-ink-900 dark:text-white">Role permissions</h2>
            {!selectedRole ? (
              <p className="text-sm text-ink-500 dark:text-slate-400">Select a role to edit permission keys.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1fr_auto_auto]">
                  <input
                    className={inputClass}
                    value={editRoleName}
                    onChange={(event) => setEditRoleName(event.target.value)}
                    placeholder="Role name"
                    disabled={updateRoleDisabled}
                  />
                  <input
                    className={inputClass}
                    value={editRoleDescription}
                    onChange={(event) => setEditRoleDescription(event.target.value)}
                    placeholder="Role description"
                    disabled={updateRoleDisabled}
                  />
                  <button
                    type="button"
                    onClick={() => void updateRole()}
                    className={buttonClass}
                    disabled={updateRoleDisabled}
                    title={canUpdateRole?.reason}
                  >
                    Update role
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteRole(selectedRole.id)}
                    className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200"
                    disabled={deleteRoleDisabled}
                    title={canDeleteRole?.reason}
                  >
                    Delete role
                  </button>
                </div>

                <input
                  className={inputClass}
                  value={permissionSearch}
                  onChange={(event) => setPermissionSearch(event.target.value)}
                  placeholder="Search permission key/resource/action"
                />

                <div className="max-h-[460px] space-y-4 overflow-y-auto rounded-xl border border-surface-200 bg-white/60 p-4 dark:border-slate-700 dark:bg-slate-900/30">
                  {groupedPermissions.map(([resource, items]) => (
                    <div key={resource} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                          {resource}
                        </p>
                        <button
                          type="button"
                          className="text-xs font-semibold text-brand-700 dark:text-brand-300"
                          onClick={() => {
                            const keys = items.map((permission) => permission.key);
                            setSelectedPermissionKeys((current) => {
                              const without = current.filter((key) => !keys.includes(key));
                              return [...without, ...keys];
                            });
                          }}
                          disabled={updatePermissionsDisabled}
                          title={canUpdatePermissions?.reason}
                        >
                          Select all in {resource}
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                        {items.map((permission) => (
                          <label
                            key={permission.id}
                            className="flex items-start gap-2 rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                          >
                            <input
                              type="checkbox"
                              checked={selectedPermissionKeys.includes(permission.key)}
                              onChange={() => togglePermission(permission.key)}
                              className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                              disabled={updatePermissionsDisabled}
                            />
                            <span>
                              <span className="block font-medium text-ink-800 dark:text-slate-200">{permission.key}</span>
                              <span className="text-xs text-ink-500 dark:text-slate-400">{permission.description || "No description"}</span>
                            </span>
                          </label>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    className={primaryButtonClass}
                    onClick={() => void saveRolePermissions()}
                    disabled={updatePermissionsDisabled}
                    title={canUpdatePermissions?.reason}
                  >
                    Save permissions
                  </button>
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => setSelectedPermissionKeys([])}
                    disabled={updatePermissionsDisabled}
                    title={canUpdatePermissions?.reason}
                  >
                    Clear selection
                  </button>
                  <p className="text-xs text-ink-500 dark:text-slate-400">Selected: {selectedPermissionKeys.length}</p>
                </div>
                {updatePermissionsDisabled ? (
                  <p className="text-xs text-ink-500 dark:text-slate-400">
                    Read-only: {canUpdatePermissions?.reason ?? "Missing permission: rbac.permissions:update"}
                  </p>
                ) : null}
              </>
            )}
          </SurfaceCard>
        </div>
      ) : null}

      {activeSection === "users" ? (
        <SurfaceCard className="space-y-4 p-5">
          <h2 className="text-lg font-bold text-ink-900 dark:text-white">User role assignments</h2>
          <p className="text-sm text-ink-500 dark:text-slate-400">
            Enter an application user id, load current roles, then save changes.
          </p>
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_auto]">
            <input
              className={inputClass}
              value={targetUserId}
              onChange={(event) => setTargetUserId(event.target.value)}
              placeholder="User id (e.g. user_1234)"
            />
            <button type="button" className={buttonClass} onClick={() => void runSafely(loadUserRoles)}>
              Load user roles
            </button>
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => void saveUserRoles()}
              disabled={updateAssignmentsDisabled}
              title={canUpdateAssignments?.reason}
            >
              Save user roles
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {roles.map((role) => (
              <label
                key={role.id}
                className="flex items-start gap-2 rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <input
                  type="checkbox"
                  checked={userRoles.includes(role.name)}
                  onChange={() =>
                    setUserRoles((current) =>
                      current.includes(role.name)
                        ? current.filter((name) => name !== role.name)
                        : [...current, role.name],
                    )
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  disabled={updateAssignmentsDisabled}
                />
                <span>
                  <span className="block font-medium text-ink-800 dark:text-slate-200">{role.name}</span>
                  <span className="text-xs text-ink-500 dark:text-slate-400">{role.description || "No description"}</span>
                </span>
              </label>
            ))}
          </div>
          {updateAssignmentsDisabled ? (
            <p className="text-xs text-ink-500 dark:text-slate-400">
              Read-only: {canUpdateAssignments?.reason ?? "Missing permission: rbac.assignments:update"}
            </p>
          ) : null}
        </SurfaceCard>
      ) : null}

      {activeSection === "files" ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[460px_1fr]">
          <SurfaceCard className="space-y-4 p-5">
            <h2 className="text-lg font-bold text-ink-900 dark:text-white">Grant file access</h2>
            <p className="text-sm text-ink-500 dark:text-slate-400">
              Add or overwrite grants per file path and subject.
            </p>
            <input
              className={inputClass}
              placeholder="File path"
              value={grantFilePath}
              onChange={(event) => setGrantFilePath(event.target.value)}
              disabled={saveFileGrantDisabled}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <select
                className={inputClass}
                value={grantSubjectType}
                onChange={(event) => setGrantSubjectType(event.target.value as "role" | "user")}
                disabled={saveFileGrantDisabled}
              >
                <option value="role">Role</option>
                <option value="user">User</option>
              </select>
              <input
                className={inputClass}
                placeholder={grantSubjectType === "role" ? "Role name" : "User id"}
                value={grantSubjectId}
                onChange={(event) => setGrantSubjectId(event.target.value)}
                disabled={saveFileGrantDisabled}
              />
              <select
                className={inputClass}
                value={grantPermission}
                onChange={(event) => setGrantPermission(event.target.value)}
                disabled={saveFileGrantDisabled}
              >
                <option value="read">read</option>
                <option value="create">create</option>
                <option value="update">update</option>
                <option value="delete">delete</option>
                <option value="share">share</option>
                <option value="list">list</option>
              </select>
            </div>
            <button
              type="button"
              className={primaryButtonClass}
              onClick={() => void saveFileGrant()}
              disabled={saveFileGrantDisabled}
              title={canShareFiles?.reason}
            >
              Save grant
            </button>
            {saveFileGrantDisabled ? (
              <p className="text-xs text-ink-500 dark:text-slate-400">
                Read-only: {canShareFiles?.reason ?? "Missing permission: files:share"}
              </p>
            ) : null}
          </SurfaceCard>

          <SurfaceCard className="space-y-4 p-5">
            <h2 className="text-lg font-bold text-ink-900 dark:text-white">Current grants</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
              <input
                className={inputClass}
                placeholder="Filter by file path"
                value={fileFilterPath}
                onChange={(event) => setFileFilterPath(event.target.value)}
              />
              <button
                type="button"
                className={buttonClass}
                onClick={() => void runSafely(() => loadFileGrants(fileFilterPath.trim() || undefined))}
              >
                Refresh
              </button>
            </div>

            <div className="max-h-[460px] overflow-y-auto rounded-xl border border-surface-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/30">
              <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
                <thead className="sticky top-0 bg-surface-100 text-xs uppercase tracking-wide text-ink-500 dark:bg-slate-900 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Path</th>
                    <th className="px-3 py-2">Subject</th>
                    <th className="px-3 py-2">Permission</th>
                  </tr>
                </thead>
                <tbody>
                  {fileGrants.map((grant) => (
                    <tr key={grant.id} className="border-t border-surface-200 dark:border-slate-800">
                      <td className="px-3 py-2">{grant.filePath}</td>
                      <td className="px-3 py-2">
                        {grant.subjectType}:{grant.subjectId}
                      </td>
                      <td className="px-3 py-2">{grant.permission}</td>
                    </tr>
                  ))}
                  {fileGrants.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="px-3 py-4 text-center text-ink-500 dark:text-slate-400">
                        No grants found.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  );
};
