import { useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
import { SurfaceCard } from "./Infographic";
import { TablePagination } from "./TablePagination";

interface RbacRole {
  id: string;
  name: string;
  description: string;
}

interface AppUserSummary {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  authSource: string;
  createdAt: string;
  updatedAt: string;
}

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

export const UserManagementPanel = () => {
  const [roles, setRoles] = useState<RbacRole[]>([]);
  const [users, setUsers] = useState<AppUserSummary[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [usersSearch, setUsersSearch] = useState("");
  const [usersLoading, setUsersLoading] = useState(false);
  const [usersError, setUsersError] = useState("");
  const [selectedUserId, setSelectedUserId] = useState("");

  const [newUserEmail, setNewUserEmail] = useState("");
  const [newUserName, setNewUserName] = useState("");
  const [newUserRole, setNewUserRole] = useState<"admin" | "user">("user");
  const [newUserPassword, setNewUserPassword] = useState("");

  const [editUserName, setEditUserName] = useState("");
  const [editUserRole, setEditUserRole] = useState<"admin" | "user">("user");
  const [editUserPassword, setEditUserPassword] = useState("");
  const [pendingDeleteUser, setPendingDeleteUser] = useState<AppUserSummary | null>(null);
  const [passwordLink, setPasswordLink] = useState<{ url: string; expiresAt: string } | null>(null);
  const [passwordLinkCopied, setPasswordLinkCopied] = useState(false);

  const [targetUserId, setTargetUserId] = useState("");
  const [userRoles, setUserRoles] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const { data: canListUsers } = useCan({ resource: "users", action: "list" });
  const { data: canCreateUser } = useCan({ resource: "users", action: "create" });
  const { data: canUpdateUser } = useCan({ resource: "users", action: "update" });
  const { data: canDeleteUser } = useCan({ resource: "users", action: "delete" });
  const { data: canUpdateAssignments } = useCan({ resource: "rbac.assignments", action: "update" });
  const { data: canSendEmail } = useCan({ resource: "email", action: "send" });

  const listUsersDisabled = !canListUsers?.can;
  const createUserDisabled = !canCreateUser?.can;
  const updateUserDisabled = !canUpdateUser?.can;
  const deleteUserDisabled = !canDeleteUser?.can;
  const updateAssignmentsDisabled = !canUpdateAssignments?.can;
  const sendEmailDisabled = !canSendEmail?.can;

  const selectedUser = useMemo(
    () => users.find((user) => user.id === selectedUserId) ?? null,
    [users, selectedUserId],
  );

  const runSafely = async (task: () => Promise<void>) => {
    setError("");
    setMessage("");
    try {
      await task();
    } catch (taskError) {
      setError(taskError instanceof Error ? taskError.message : "Action failed");
    }
  };

  const loadRoles = async () => {
    const response = await apiFetch(`${API_URL}/rbac/roles`);
    if (!response.ok) {
      throw new Error(await readError(response));
    }
    const payload = (await response.json()) as { data?: RbacRole[] };
    setRoles(Array.isArray(payload.data) ? payload.data : []);
  };

  const loadUsers = async () => {
    setUsersLoading(true);
    setUsersError("");
    if (listUsersDisabled) {
      setUsers([]);
      setUsersTotal(0);
      setUsersLoading(false);
      return;
    }

    const limit = 25;
    const offset = (usersPage - 1) * limit;
    const query = new URLSearchParams();
    query.set("limit", String(limit));
    query.set("offset", String(offset));
    if (usersSearch.trim()) {
      query.set("search", usersSearch.trim());
    }

    const response = await apiFetch(`${API_URL}/admin/users?${query.toString()}`);
    if (!response.ok) {
      const message = await readError(response);
      setUsersError(message);
      setUsersLoading(false);
      return;
    }

    const payload = (await response.json()) as {
      data?: AppUserSummary[];
      meta?: { total?: number; limit?: number; offset?: number };
    };
    setUsers(Array.isArray(payload.data) ? payload.data : []);
    setUsersTotal(Number(payload.meta?.total ?? 0));
    setUsersLoading(false);
  };

  const loadUserRoles = async (userId?: string) => {
    const resolvedId = (userId ?? targetUserId).trim();
    if (!resolvedId) {
      throw new Error("User id is required.");
    }

    const response = await apiFetch(`${API_URL}/rbac/users/${encodeURIComponent(resolvedId)}/roles`);
    if (!response.ok) {
      throw new Error(await readError(response));
    }
    const payload = (await response.json()) as { data?: string[] };
    setUserRoles(Array.isArray(payload.data) ? payload.data : []);
  };

  useEffect(() => {
    void runSafely(async () => {
      await Promise.all([loadRoles(), loadUsers()]);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedUser) {
      setEditUserName("");
      setEditUserRole("user");
      setEditUserPassword("");
      setPasswordLink(null);
      setPasswordLinkCopied(false);
      return;
    }
    setEditUserName(selectedUser.name);
    setEditUserRole(selectedUser.role);
    setPasswordLink(null);
    setPasswordLinkCopied(false);
  }, [selectedUser]);

  useEffect(() => {
    if (!selectedUserId) {
      return;
    }
    setTargetUserId(selectedUserId);
    void runSafely(() => loadUserRoles(selectedUserId));
  }, [selectedUserId]);

  useEffect(() => {
    void runSafely(loadUsers);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [usersPage, usersSearch]);

  const createUser = () =>
    runSafely(async () => {
      if (!newUserEmail.trim() || !newUserName.trim() || !newUserPassword.trim()) {
        throw new Error("Email, name, and password are required.");
      }
      const response = await apiFetch(`${API_URL}/admin/users`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: newUserEmail.trim(),
          name: newUserName.trim(),
          role: newUserRole,
          password: newUserPassword,
        }),
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      setNewUserEmail("");
      setNewUserName("");
      setNewUserPassword("");
      await loadUsers();
      setMessage("User created.");
    });

  const updateUser = () =>
    runSafely(async () => {
      if (!selectedUserId) {
        throw new Error("Select a user first.");
      }
      const payload: Record<string, unknown> = {};
      if (editUserName.trim()) {
        payload.name = editUserName.trim();
      }
      if (editUserRole) {
        payload.role = editUserRole;
      }
      if (editUserPassword.trim()) {
        payload.password = editUserPassword;
      }
      const response = await apiFetch(`${API_URL}/admin/users/${encodeURIComponent(selectedUserId)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      setEditUserPassword("");
      await loadUsers();
      setMessage(editUserPassword ? "User updated and password reset." : "User updated.");
    });

  const generatePasswordLink = () =>
    runSafely(async () => {
      if (!selectedUserId) {
        throw new Error("Select a user first.");
      }
      const response = await apiFetch(
        `${API_URL}/admin/users/${encodeURIComponent(selectedUserId)}/password-link`,
        {
          method: "POST",
        },
      );
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const payload = (await response.json()) as { data?: { url?: string; expiresAt?: string } };
      if (!payload.data?.url || !payload.data.expiresAt) {
        throw new Error("Password link response incomplete.");
      }
      setPasswordLink({ url: payload.data.url, expiresAt: payload.data.expiresAt });
      setPasswordLinkCopied(false);
      setMessage("Password reset link generated.");
    });

  const sendPasswordLink = () =>
    runSafely(async () => {
      if (!selectedUserId) {
        throw new Error("Select a user first.");
      }
      const response = await apiFetch(
        `${API_URL}/admin/users/${encodeURIComponent(selectedUserId)}/password-link`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sendEmail: true }),
        },
      );
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      const payload = (await response.json()) as { data?: { url?: string; expiresAt?: string } };
      if (payload.data?.url && payload.data.expiresAt) {
        setPasswordLink({ url: payload.data.url, expiresAt: payload.data.expiresAt });
        setPasswordLinkCopied(false);
      }
      setMessage("Password reset email sent.");
    });

  const deleteUser = () =>
    runSafely(async () => {
      if (!pendingDeleteUser) {
        return;
      }
      const response = await apiFetch(`${API_URL}/admin/users/${encodeURIComponent(pendingDeleteUser.id)}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        throw new Error(await readError(response));
      }
      if (selectedUserId === pendingDeleteUser.id) {
        setSelectedUserId("");
        setTargetUserId("");
        setUserRoles([]);
      }
      setPendingDeleteUser(null);
      await loadUsers();
      setMessage("User deleted.");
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

  return (
    <div className="space-y-6">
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

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <SurfaceCard className="space-y-4 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink-900 dark:text-white">User Directory</h2>
              <p className="text-sm text-ink-500 dark:text-slate-400">
                Search and select a user to edit details and RBAC assignments.
              </p>
            </div>
            <button
              type="button"
              className={buttonClass}
              onClick={() => void runSafely(loadUsers)}
              disabled={listUsersDisabled}
              data-testid="users-refresh"
            >
              Refresh
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              className={inputClass}
              value={usersSearch}
              onChange={(event) => {
                setUsersSearch(event.target.value);
                setUsersPage(1);
              }}
              placeholder="Search by name or email"
              disabled={listUsersDisabled}
              data-testid="users-search"
            />
          </div>
          <TablePagination
            className="mt-2 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
            totalItems={usersTotal}
            page={usersPage}
            pageSize={25}
            onPageChange={setUsersPage}
          />
          {usersError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {usersError}
            </div>
          ) : null}
          <div className="max-h-[420px] overflow-y-auto rounded-xl border border-surface-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/30">
            <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200" data-testid="users-table">
              <thead className="sticky top-0 bg-surface-100 text-xs uppercase tracking-wide text-ink-500 dark:bg-slate-900 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2">Email</th>
                  <th className="px-3 py-2">Name</th>
                  <th className="px-3 py-2">Role</th>
                  <th className="px-3 py-2">Source</th>
                  <th className="px-3 py-2">Action</th>
                </tr>
              </thead>
              <tbody>
                {usersLoading ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-ink-500 dark:text-slate-400">
                      Loading users...
                    </td>
                  </tr>
                ) : users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-4 text-center text-ink-500 dark:text-slate-400">
                      No users found.
                    </td>
                  </tr>
                ) : (
                  users.map((user) => (
                    <tr key={user.id} className="border-t border-surface-200 dark:border-slate-800">
                      <td className="px-3 py-2">{user.email}</td>
                      <td className="px-3 py-2">{user.name}</td>
                      <td className="px-3 py-2">{user.role}</td>
                      <td className="px-3 py-2">{user.authSource}</td>
                      <td className="px-3 py-2">
                        <button
                          type="button"
                          className={buttonClass}
                          onClick={() => setSelectedUserId(user.id)}
                          data-testid={`users-select-${user.id}`}
                        >
                          {selectedUserId === user.id ? "Selected" : "Select"}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {listUsersDisabled ? (
            <p className="text-xs text-ink-500 dark:text-slate-400">
              Read-only: {canListUsers?.reason ?? "Missing permission: users:list"}
            </p>
          ) : null}
        </SurfaceCard>

        <SurfaceCard className="space-y-4 p-5">
          <h2 className="text-lg font-bold text-ink-900 dark:text-white">Create User</h2>
          <p className="text-sm text-ink-500 dark:text-slate-400">
            Provision a direct login user and assign the base role.
          </p>
          <input
            className={inputClass}
            placeholder="Email"
            value={newUserEmail}
            onChange={(event) => setNewUserEmail(event.target.value)}
            disabled={createUserDisabled}
            data-testid="users-create-email"
          />
          <input
            className={inputClass}
            placeholder="Full name"
            value={newUserName}
            onChange={(event) => setNewUserName(event.target.value)}
            disabled={createUserDisabled}
            data-testid="users-create-name"
          />
          <select
            className={inputClass}
            value={newUserRole}
            onChange={(event) => setNewUserRole(event.target.value as "admin" | "user")}
            disabled={createUserDisabled}
            data-testid="users-create-role"
          >
            <option value="user">user</option>
            <option value="admin">admin</option>
          </select>
          <input
            className={inputClass}
            placeholder="Temporary password"
            type="password"
            value={newUserPassword}
            onChange={(event) => setNewUserPassword(event.target.value)}
            disabled={createUserDisabled}
            data-testid="users-create-password"
          />
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => void createUser()}
            disabled={createUserDisabled}
            title={canCreateUser?.reason}
            data-testid="users-create-submit"
          >
            Create user
          </button>
          {createUserDisabled ? (
            <p className="text-xs text-ink-500 dark:text-slate-400">
              Read-only: {canCreateUser?.reason ?? "Missing permission: users:create"}
            </p>
          ) : null}
        </SurfaceCard>
      </div>

      <SurfaceCard className="space-y-4 p-5">
        <h2 className="text-lg font-bold text-ink-900 dark:text-white">Selected User</h2>
        {!selectedUser ? (
          <p className="text-sm text-ink-500 dark:text-slate-400">Select a user from the directory.</p>
        ) : (
          <>
            <div className="rounded-xl border border-surface-200 bg-white/60 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/30">
              <p className="font-semibold text-ink-900 dark:text-white">{selectedUser.email}</p>
              <p className="text-xs text-ink-500 dark:text-slate-400">
                ID: {selectedUser.id} · Source: {selectedUser.authSource}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1fr]">
              <input
                className={inputClass}
                value={editUserName}
                onChange={(event) => setEditUserName(event.target.value)}
                placeholder="Display name"
                disabled={updateUserDisabled}
                data-testid="users-edit-name"
              />
              <select
                className={inputClass}
                value={editUserRole}
                onChange={(event) => setEditUserRole(event.target.value as "admin" | "user")}
                disabled={updateUserDisabled}
                data-testid="users-edit-role"
              >
                <option value="user">user</option>
                <option value="admin">admin</option>
              </select>
              <input
                className={inputClass}
                value={editUserPassword}
                onChange={(event) => setEditUserPassword(event.target.value)}
                placeholder={selectedUser.authSource === "direct" ? "Reset password (optional)" : "SSO user password disabled"}
                type="password"
                disabled={updateUserDisabled || selectedUser.authSource !== "direct"}
                data-testid="users-edit-password"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryButtonClass}
                onClick={() => void updateUser()}
                disabled={updateUserDisabled}
                title={canUpdateUser?.reason}
                data-testid="users-edit-submit"
              >
                Save changes
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() => void generatePasswordLink()}
                disabled={updateUserDisabled || selectedUser.authSource !== "direct"}
                title={
                  selectedUser.authSource !== "direct"
                    ? "Password links are only available for direct users."
                    : canUpdateUser?.reason
                }
                data-testid="users-password-link"
              >
                Generate password link
              </button>
              <button
                type="button"
                className={buttonClass}
                onClick={() => void sendPasswordLink()}
                disabled={updateUserDisabled || sendEmailDisabled || selectedUser.authSource !== "direct"}
                title={
                  selectedUser.authSource !== "direct"
                    ? "Password links are only available for direct users."
                    : sendEmailDisabled
                      ? canSendEmail?.reason
                      : canUpdateUser?.reason
                }
                data-testid="users-password-link-send"
              >
                Send password link
              </button>
              <button
                type="button"
                className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200"
                onClick={() => setPendingDeleteUser(selectedUser)}
                disabled={deleteUserDisabled}
                title={canDeleteUser?.reason}
                data-testid="users-delete"
              >
                Delete user
              </button>
            </div>
            {passwordLink ? (
              <div className="rounded-xl border border-surface-200 bg-white/60 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/30">
                <p className="font-semibold text-ink-900 dark:text-white">Password reset link</p>
                <p className="text-xs text-ink-500 dark:text-slate-400">
                  Expires at {new Date(passwordLink.expiresAt).toLocaleString()}.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    className={inputClass}
                    value={passwordLink.url}
                    readOnly
                    data-testid="users-password-link-input"
                  />
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => {
                      const clipboardPromise = navigator.clipboard?.writeText(passwordLink.url);
                      if (!clipboardPromise) {
                        setPasswordLinkCopied(false);
                        return;
                      }
                      void clipboardPromise
                        .then(() => setPasswordLinkCopied(true))
                        .catch(() => setPasswordLinkCopied(false));
                    }}
                    data-testid="users-password-link-copy"
                  >
                    {passwordLinkCopied ? "Copied" : "Copy link"}
                  </button>
                </div>
              </div>
            ) : null}
            {updateUserDisabled ? (
              <p className="text-xs text-ink-500 dark:text-slate-400">
                Read-only: {canUpdateUser?.reason ?? "Missing permission: users:update"}
              </p>
            ) : null}
          </>
        )}
      </SurfaceCard>

      <SurfaceCard className="space-y-4 p-5">
        <h2 className="text-lg font-bold text-ink-900 dark:text-white">RBAC Role Assignments</h2>
        <p className="text-sm text-ink-500 dark:text-slate-400">
          Assign RBAC roles to the selected user.
        </p>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_auto]">
          <input
            className={inputClass}
            value={targetUserId}
            onChange={(event) => setTargetUserId(event.target.value)}
            placeholder="User id (e.g. user_1234)"
            data-testid="users-target-id"
          />
          <button type="button" className={buttonClass} onClick={() => void runSafely(() => loadUserRoles())} data-testid="users-load-roles">
            Load user roles
          </button>
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => void saveUserRoles()}
            disabled={updateAssignmentsDisabled}
            title={canUpdateAssignments?.reason}
            data-testid="users-save-roles"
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

      {pendingDeleteUser ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
            <h4 className="text-base font-semibold text-ink-900 dark:text-white">Delete User</h4>
            <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
              Delete user <span className="font-semibold">{pendingDeleteUser.email}</span>?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                className={buttonClass}
                onClick={() => setPendingDeleteUser(null)}
                data-testid="users-delete-cancel"
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded-2xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white"
                onClick={() => void deleteUser()}
                data-testid="users-delete-confirm"
              >
                Confirm delete
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
};
