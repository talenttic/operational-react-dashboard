import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { useCan } from "@refinedev/core";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
import { SurfaceCard } from "./Infographic";
import { TablePagination } from "./TablePagination";
const buttonClass = "rounded-2xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
const primaryButtonClass = "rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50";
const inputClass = "w-full rounded-xl border-surface-200 bg-white text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
const readError = async (response) => {
    const fallback = `${response.status} ${response.statusText}`.trim();
    const body = (await response.json().catch(() => ({})));
    return body.error ?? fallback;
};
export const UserManagementPanel = () => {
    const [roles, setRoles] = useState([]);
    const [users, setUsers] = useState([]);
    const [usersTotal, setUsersTotal] = useState(0);
    const [usersPage, setUsersPage] = useState(1);
    const [usersSearch, setUsersSearch] = useState("");
    const [usersLoading, setUsersLoading] = useState(false);
    const [usersError, setUsersError] = useState("");
    const [selectedUserId, setSelectedUserId] = useState("");
    const [newUserEmail, setNewUserEmail] = useState("");
    const [newUserName, setNewUserName] = useState("");
    const [newUserRole, setNewUserRole] = useState("user");
    const [newUserPassword, setNewUserPassword] = useState("");
    const [editUserName, setEditUserName] = useState("");
    const [editUserRole, setEditUserRole] = useState("user");
    const [editUserPassword, setEditUserPassword] = useState("");
    const [pendingDeleteUser, setPendingDeleteUser] = useState(null);
    const [passwordLink, setPasswordLink] = useState(null);
    const [passwordLinkCopied, setPasswordLinkCopied] = useState(false);
    const [targetUserId, setTargetUserId] = useState("");
    const [userRoles, setUserRoles] = useState([]);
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
    const selectedUser = useMemo(() => users.find((user) => user.id === selectedUserId) ?? null, [users, selectedUserId]);
    const runSafely = async (task) => {
        setError("");
        setMessage("");
        try {
            await task();
        }
        catch (taskError) {
            setError(taskError instanceof Error ? taskError.message : "Action failed");
        }
    };
    const loadRoles = async () => {
        const response = await apiFetch(`${API_URL}/rbac/roles`);
        if (!response.ok) {
            throw new Error(await readError(response));
        }
        const payload = (await response.json());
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
        const payload = (await response.json());
        setUsers(Array.isArray(payload.data) ? payload.data : []);
        setUsersTotal(Number(payload.meta?.total ?? 0));
        setUsersLoading(false);
    };
    const loadUserRoles = async (userId) => {
        const resolvedId = (userId ?? targetUserId).trim();
        if (!resolvedId) {
            throw new Error("User id is required.");
        }
        const response = await apiFetch(`${API_URL}/rbac/users/${encodeURIComponent(resolvedId)}/roles`);
        if (!response.ok) {
            throw new Error(await readError(response));
        }
        const payload = (await response.json());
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
    const createUser = () => runSafely(async () => {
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
    const updateUser = () => runSafely(async () => {
        if (!selectedUserId) {
            throw new Error("Select a user first.");
        }
        const payload = {};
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
    const generatePasswordLink = () => runSafely(async () => {
        if (!selectedUserId) {
            throw new Error("Select a user first.");
        }
        const response = await apiFetch(`${API_URL}/admin/users/${encodeURIComponent(selectedUserId)}/password-link`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(await readError(response));
        }
        const payload = (await response.json());
        if (!payload.data?.url || !payload.data.expiresAt) {
            throw new Error("Password link response incomplete.");
        }
        setPasswordLink({ url: payload.data.url, expiresAt: payload.data.expiresAt });
        setPasswordLinkCopied(false);
        setMessage("Password reset link generated.");
    });
    const sendPasswordLink = () => runSafely(async () => {
        if (!selectedUserId) {
            throw new Error("Select a user first.");
        }
        const response = await apiFetch(`${API_URL}/admin/users/${encodeURIComponent(selectedUserId)}/password-link`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ sendEmail: true }),
        });
        if (!response.ok) {
            throw new Error(await readError(response));
        }
        const payload = (await response.json());
        if (payload.data?.url && payload.data.expiresAt) {
            setPasswordLink({ url: payload.data.url, expiresAt: payload.data.expiresAt });
            setPasswordLinkCopied(false);
        }
        setMessage("Password reset email sent.");
    });
    const deleteUser = () => runSafely(async () => {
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
    const saveUserRoles = () => runSafely(async () => {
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
    return (_jsxs("div", { className: "space-y-6", children: [error ? (_jsx(SurfaceCard, { className: "border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200", children: error })) : null, message ? (_jsx(SurfaceCard, { className: "border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200", children: message })) : null, _jsxs("div", { className: "grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_0.8fr]", children: [_jsxs(SurfaceCard, { className: "space-y-4 p-5", children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsxs("div", { children: [_jsx("h2", { className: "text-lg font-bold text-ink-900 dark:text-white", children: "User Directory" }), _jsx("p", { className: "text-sm text-ink-500 dark:text-slate-400", children: "Search and select a user to edit details and RBAC assignments." })] }), _jsx("button", { type: "button", className: buttonClass, onClick: () => void runSafely(loadUsers), disabled: listUsersDisabled, "data-testid": "users-refresh", children: "Refresh" })] }), _jsx("div", { className: "flex flex-wrap gap-2", children: _jsx("input", { className: inputClass, value: usersSearch, onChange: (event) => {
                                        setUsersSearch(event.target.value);
                                        setUsersPage(1);
                                    }, placeholder: "Search by name or email", disabled: listUsersDisabled, "data-testid": "users-search" }) }), _jsx(TablePagination, { className: "mt-2 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: usersTotal, page: usersPage, pageSize: 25, onPageChange: setUsersPage }), usersError ? (_jsx("div", { className: "rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700", children: usersError })) : null, _jsx("div", { className: "max-h-[420px] overflow-y-auto rounded-xl border border-surface-200 bg-white/60 dark:border-slate-700 dark:bg-slate-900/30", children: _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", "data-testid": "users-table", children: [_jsx("thead", { className: "sticky top-0 bg-surface-100 text-xs uppercase tracking-wide text-ink-500 dark:bg-slate-900 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Email" }), _jsx("th", { className: "px-3 py-2", children: "Name" }), _jsx("th", { className: "px-3 py-2", children: "Role" }), _jsx("th", { className: "px-3 py-2", children: "Source" }), _jsx("th", { className: "px-3 py-2", children: "Action" })] }) }), _jsx("tbody", { children: usersLoading ? (_jsx("tr", { children: _jsx("td", { colSpan: 5, className: "px-3 py-4 text-center text-ink-500 dark:text-slate-400", children: "Loading users..." }) })) : users.length === 0 ? (_jsx("tr", { children: _jsx("td", { colSpan: 5, className: "px-3 py-4 text-center text-ink-500 dark:text-slate-400", children: "No users found." }) })) : (users.map((user) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-2", children: user.email }), _jsx("td", { className: "px-3 py-2", children: user.name }), _jsx("td", { className: "px-3 py-2", children: user.role }), _jsx("td", { className: "px-3 py-2", children: user.authSource }), _jsx("td", { className: "px-3 py-2", children: _jsx("button", { type: "button", className: buttonClass, onClick: () => setSelectedUserId(user.id), "data-testid": `users-select-${user.id}`, children: selectedUserId === user.id ? "Selected" : "Select" }) })] }, user.id)))) })] }) }), listUsersDisabled ? (_jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Read-only: ", canListUsers?.reason ?? "Missing permission: users:list"] })) : null] }), _jsxs(SurfaceCard, { className: "space-y-4 p-5", children: [_jsx("h2", { className: "text-lg font-bold text-ink-900 dark:text-white", children: "Create User" }), _jsx("p", { className: "text-sm text-ink-500 dark:text-slate-400", children: "Provision a direct login user and assign the base role." }), _jsx("input", { className: inputClass, placeholder: "Email", value: newUserEmail, onChange: (event) => setNewUserEmail(event.target.value), disabled: createUserDisabled, "data-testid": "users-create-email" }), _jsx("input", { className: inputClass, placeholder: "Full name", value: newUserName, onChange: (event) => setNewUserName(event.target.value), disabled: createUserDisabled, "data-testid": "users-create-name" }), _jsxs("select", { className: inputClass, value: newUserRole, onChange: (event) => setNewUserRole(event.target.value), disabled: createUserDisabled, "data-testid": "users-create-role", children: [_jsx("option", { value: "user", children: "user" }), _jsx("option", { value: "admin", children: "admin" })] }), _jsx("input", { className: inputClass, placeholder: "Temporary password", type: "password", value: newUserPassword, onChange: (event) => setNewUserPassword(event.target.value), disabled: createUserDisabled, "data-testid": "users-create-password" }), _jsx("button", { type: "button", className: primaryButtonClass, onClick: () => void createUser(), disabled: createUserDisabled, title: canCreateUser?.reason, "data-testid": "users-create-submit", children: "Create user" }), createUserDisabled ? (_jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Read-only: ", canCreateUser?.reason ?? "Missing permission: users:create"] })) : null] })] }), _jsxs(SurfaceCard, { className: "space-y-4 p-5", children: [_jsx("h2", { className: "text-lg font-bold text-ink-900 dark:text-white", children: "Selected User" }), !selectedUser ? (_jsx("p", { className: "text-sm text-ink-500 dark:text-slate-400", children: "Select a user from the directory." })) : (_jsxs(_Fragment, { children: [_jsxs("div", { className: "rounded-xl border border-surface-200 bg-white/60 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/30", children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: selectedUser.email }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["ID: ", selectedUser.id, " \u00B7 Source: ", selectedUser.authSource] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1fr]", children: [_jsx("input", { className: inputClass, value: editUserName, onChange: (event) => setEditUserName(event.target.value), placeholder: "Display name", disabled: updateUserDisabled, "data-testid": "users-edit-name" }), _jsxs("select", { className: inputClass, value: editUserRole, onChange: (event) => setEditUserRole(event.target.value), disabled: updateUserDisabled, "data-testid": "users-edit-role", children: [_jsx("option", { value: "user", children: "user" }), _jsx("option", { value: "admin", children: "admin" })] }), _jsx("input", { className: inputClass, value: editUserPassword, onChange: (event) => setEditUserPassword(event.target.value), placeholder: selectedUser.authSource === "direct" ? "Reset password (optional)" : "SSO user password disabled", type: "password", disabled: updateUserDisabled || selectedUser.authSource !== "direct", "data-testid": "users-edit-password" })] }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", className: primaryButtonClass, onClick: () => void updateUser(), disabled: updateUserDisabled, title: canUpdateUser?.reason, "data-testid": "users-edit-submit", children: "Save changes" }), _jsx("button", { type: "button", className: buttonClass, onClick: () => void generatePasswordLink(), disabled: updateUserDisabled || selectedUser.authSource !== "direct", title: selectedUser.authSource !== "direct"
                                            ? "Password links are only available for direct users."
                                            : canUpdateUser?.reason, "data-testid": "users-password-link", children: "Generate password link" }), _jsx("button", { type: "button", className: buttonClass, onClick: () => void sendPasswordLink(), disabled: updateUserDisabled || sendEmailDisabled || selectedUser.authSource !== "direct", title: selectedUser.authSource !== "direct"
                                            ? "Password links are only available for direct users."
                                            : sendEmailDisabled
                                                ? canSendEmail?.reason
                                                : canUpdateUser?.reason, "data-testid": "users-password-link-send", children: "Send password link" }), _jsx("button", { type: "button", className: "rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200", onClick: () => setPendingDeleteUser(selectedUser), disabled: deleteUserDisabled, title: canDeleteUser?.reason, "data-testid": "users-delete", children: "Delete user" })] }), passwordLink ? (_jsxs("div", { className: "rounded-xl border border-surface-200 bg-white/60 p-3 text-sm dark:border-slate-700 dark:bg-slate-900/30", children: [_jsx("p", { className: "font-semibold text-ink-900 dark:text-white", children: "Password reset link" }), _jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Expires at ", new Date(passwordLink.expiresAt).toLocaleString(), "."] }), _jsxs("div", { className: "mt-2 flex flex-wrap items-center gap-2", children: [_jsx("input", { className: inputClass, value: passwordLink.url, readOnly: true, "data-testid": "users-password-link-input" }), _jsx("button", { type: "button", className: buttonClass, onClick: () => {
                                                    const clipboardPromise = navigator.clipboard?.writeText(passwordLink.url);
                                                    if (!clipboardPromise) {
                                                        setPasswordLinkCopied(false);
                                                        return;
                                                    }
                                                    void clipboardPromise
                                                        .then(() => setPasswordLinkCopied(true))
                                                        .catch(() => setPasswordLinkCopied(false));
                                                }, "data-testid": "users-password-link-copy", children: passwordLinkCopied ? "Copied" : "Copy link" })] })] })) : null, updateUserDisabled ? (_jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Read-only: ", canUpdateUser?.reason ?? "Missing permission: users:update"] })) : null] }))] }), _jsxs(SurfaceCard, { className: "space-y-4 p-5", children: [_jsx("h2", { className: "text-lg font-bold text-ink-900 dark:text-white", children: "RBAC Role Assignments" }), _jsx("p", { className: "text-sm text-ink-500 dark:text-slate-400", children: "Assign RBAC roles to the selected user." }), _jsxs("div", { className: "grid grid-cols-1 gap-3 lg:grid-cols-[1fr_auto_auto]", children: [_jsx("input", { className: inputClass, value: targetUserId, onChange: (event) => setTargetUserId(event.target.value), placeholder: "User id (e.g. user_1234)", "data-testid": "users-target-id" }), _jsx("button", { type: "button", className: buttonClass, onClick: () => void runSafely(() => loadUserRoles()), "data-testid": "users-load-roles", children: "Load user roles" }), _jsx("button", { type: "button", className: primaryButtonClass, onClick: () => void saveUserRoles(), disabled: updateAssignmentsDisabled, title: canUpdateAssignments?.reason, "data-testid": "users-save-roles", children: "Save user roles" })] }), _jsx("div", { className: "grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3", children: roles.map((role) => (_jsxs("label", { className: "flex items-start gap-2 rounded-lg border border-surface-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("input", { type: "checkbox", checked: userRoles.includes(role.name), onChange: () => setUserRoles((current) => current.includes(role.name)
                                        ? current.filter((name) => name !== role.name)
                                        : [...current, role.name]), className: "mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500", disabled: updateAssignmentsDisabled }), _jsxs("span", { children: [_jsx("span", { className: "block font-medium text-ink-800 dark:text-slate-200", children: role.name }), _jsx("span", { className: "text-xs text-ink-500 dark:text-slate-400", children: role.description || "No description" })] })] }, role.id))) }), updateAssignmentsDisabled ? (_jsxs("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: ["Read-only: ", canUpdateAssignments?.reason ?? "Missing permission: rbac.assignments:update"] })) : null] }), pendingDeleteUser ? (_jsx("div", { className: "fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4", children: _jsxs("div", { className: "w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900", children: [_jsx("h4", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Delete User" }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["Delete user ", _jsx("span", { className: "font-semibold", children: pendingDeleteUser.email }), "?"] }), _jsxs("div", { className: "mt-4 flex justify-end gap-2", children: [_jsx("button", { type: "button", className: buttonClass, onClick: () => setPendingDeleteUser(null), "data-testid": "users-delete-cancel", children: "Cancel" }), _jsx("button", { type: "button", className: "rounded-2xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white", onClick: () => void deleteUser(), "data-testid": "users-delete-confirm", children: "Confirm delete" })] })] }) })) : null] }));
};
