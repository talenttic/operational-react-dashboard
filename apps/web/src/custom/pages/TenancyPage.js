import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useCan } from "@refinedev/core";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
export const TenancyPage = () => {
    const { data: canList } = useCan({ resource: "tenancy", action: "list" });
    const { data: canUpdate } = useCan({ resource: "tenancy", action: "update" });
    const [tenants, setTenants] = useState([]);
    const [environments, setEnvironments] = useState([]);
    const [selectedTenantId, setSelectedTenantId] = useState("");
    const [newTenantName, setNewTenantName] = useState("");
    const [newTenantSlug, setNewTenantSlug] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [tenantsPage, setTenantsPage] = useState(1);
    const [envPage, setEnvPage] = useState(1);
    const tenantsPageSize = 10;
    const envPageSize = 12;
    const filteredEnvironments = useMemo(() => {
        if (!selectedTenantId) {
            return environments;
        }
        return environments.filter((environment) => environment.tenantId === selectedTenantId);
    }, [environments, selectedTenantId]);
    useEffect(() => {
        setTenantsPage(1);
    }, [tenants.length]);
    useEffect(() => {
        setEnvPage(1);
    }, [filteredEnvironments.length, selectedTenantId]);
    const tenantsTotalPages = Math.max(1, Math.ceil(tenants.length / tenantsPageSize));
    const safeTenantsPage = Math.min(Math.max(tenantsPage, 1), tenantsTotalPages);
    const tenantsStart = (safeTenantsPage - 1) * tenantsPageSize;
    const pagedTenants = tenants.slice(tenantsStart, tenantsStart + tenantsPageSize);
    const envTotalPages = Math.max(1, Math.ceil(filteredEnvironments.length / envPageSize));
    const safeEnvPage = Math.min(Math.max(envPage, 1), envTotalPages);
    const envStart = (safeEnvPage - 1) * envPageSize;
    const pagedEnvironments = filteredEnvironments.slice(envStart, envStart + envPageSize);
    const loadTenants = async () => {
        const response = await apiFetch(`${API_URL}/plugin/tenancy/tenants`);
        if (!response.ok) {
            throw new Error(`Failed to load tenants (${response.status})`);
        }
        const json = (await response.json());
        setTenants(json.data ?? []);
    };
    const loadEnvironments = async (tenantId) => {
        const query = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
        const response = await apiFetch(`${API_URL}/plugin/tenancy/environments${query}`);
        if (!response.ok) {
            throw new Error(`Failed to load environments (${response.status})`);
        }
        const json = (await response.json());
        setEnvironments(json.data ?? []);
    };
    const refresh = async (tenantId) => {
        setLoading(true);
        setError("");
        try {
            await Promise.all([loadTenants(), loadEnvironments(tenantId)]);
        }
        catch (refreshError) {
            setError(refreshError instanceof Error ? refreshError.message : "Failed to load tenancy data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        if (!canList?.can) {
            return;
        }
        void refresh();
    }, [canList?.can]);
    const createTenant = async () => {
        const name = newTenantName.trim();
        const slug = newTenantSlug.trim();
        if (!name || !slug) {
            setError("Tenant name and slug are required.");
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/tenancy/tenants`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name, slug, status: "active" }),
        });
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            throw new Error(json.error ?? `Failed to create tenant (${response.status})`);
        }
        setNewTenantName("");
        setNewTenantSlug("");
        await refresh();
    };
    const toggleTenantStatus = async (tenant) => {
        const nextStatus = tenant.status === "active" ? "inactive" : "active";
        const response = await apiFetch(`${API_URL}/plugin/tenancy/tenants/${encodeURIComponent(tenant.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ status: nextStatus }),
        });
        if (!response.ok) {
            const json = (await response.json().catch(() => ({})));
            throw new Error(json.error ?? `Failed to update tenant (${response.status})`);
        }
        await refresh(selectedTenantId || undefined);
    };
    if (canList?.can === false) {
        return (_jsx(SurfaceCard, { className: "p-6", children: _jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "You do not have permission to access tenant management." }) }));
    }
    return (_jsxs("div", { className: "space-y-6", children: [_jsx(SectionHeader, { title: "Tenant / Environment Management", subtitle: "Manage tenant inventory and inspect scoped environments for profile-aware operations." }), error ? (_jsx(SurfaceCard, { className: "border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-200", children: error })) : null, _jsx(SurfaceCard, { className: "p-4", children: _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-2", children: [_jsxs("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: ["Route: ", _jsx("code", { children: "/plugins/tenancy" })] }), _jsx("button", { type: "button", onClick: () => void refresh(selectedTenantId || undefined), disabled: loading, className: "rounded-md border border-surface-200 px-3 py-1.5 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: loading ? "Refreshing..." : "Refresh" })] }) }), _jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Tenant Inventory" }), _jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: tenants.length, page: safeTenantsPage, pageSize: tenantsPageSize, onPageChange: setTenantsPage }), _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Name" }), _jsx("th", { className: "px-3 py-2", children: "Slug" }), _jsx("th", { className: "px-3 py-2", children: "Status" }), _jsx("th", { className: "px-3 py-2", children: "Updated" }), _jsx("th", { className: "px-3 py-2", children: "Actions" })] }) }), _jsx("tbody", { children: pagedTenants.map((tenant) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3 font-semibold", children: tenant.name }), _jsx("td", { className: "px-3 py-3", children: tenant.slug }), _jsx("td", { className: "px-3 py-3", children: tenant.status }), _jsx("td", { className: "px-3 py-3", children: new Date(tenant.updatedAt).toLocaleString() }), _jsx("td", { className: "px-3 py-3", children: _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { type: "button", onClick: () => {
                                                                    setSelectedTenantId(tenant.id);
                                                                    void loadEnvironments(tenant.id).catch((loadError) => {
                                                                        setError(loadError instanceof Error ? loadError.message : "Failed to load environments");
                                                                    });
                                                                }, className: "rounded-md border border-surface-200 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200", children: "Select" }), _jsx("button", { type: "button", disabled: !canUpdate?.can, onClick: () => void toggleTenantStatus(tenant).catch((updateError) => {
                                                                    setError(updateError instanceof Error ? updateError.message : "Failed to update tenant");
                                                                }), className: "rounded-md border border-surface-200 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: tenant.status === "active" ? "Deactivate" : "Activate" })] }) })] }, tenant.id))) })] })] })] }), _jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Create Tenant" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-3", children: [_jsx("input", { value: newTenantName, onChange: (event) => setNewTenantName(event.target.value), placeholder: "Tenant name", className: "rounded-md border border-surface-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: newTenantSlug, onChange: (event) => setNewTenantSlug(event.target.value), placeholder: "tenant-slug", className: "rounded-md border border-surface-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("button", { type: "button", disabled: !canUpdate?.can, onClick: () => void createTenant().catch((createError) => {
                                    setError(createError instanceof Error ? createError.message : "Failed to create tenant");
                                }), className: "rounded-md border border-surface-200 px-3 py-1.5 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200", children: "Create" })] })] }), _jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Environment Scope" }), _jsxs("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: ["Showing ", filteredEnvironments.length, " environments", selectedTenantId ? ` for ${selectedTenantId}` : "", "."] }), _jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: filteredEnvironments.length, page: safeEnvPage, pageSize: envPageSize, onPageChange: setEnvPage }), _jsxs("table", { className: "min-w-full text-left text-sm text-ink-800 dark:text-slate-200", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-3 py-2", children: "Tenant" }), _jsx("th", { className: "px-3 py-2", children: "Environment" }), _jsx("th", { className: "px-3 py-2", children: "Type" }), _jsx("th", { className: "px-3 py-2", children: "Region" }), _jsx("th", { className: "px-3 py-2", children: "Default" })] }) }), _jsx("tbody", { children: pagedEnvironments.map((environment) => (_jsxs("tr", { className: "border-t border-surface-200 dark:border-slate-800", children: [_jsx("td", { className: "px-3 py-3", children: environment.tenantName }), _jsx("td", { className: "px-3 py-3 font-semibold", children: environment.name }), _jsx("td", { className: "px-3 py-3", children: environment.environmentType }), _jsx("td", { className: "px-3 py-3", children: environment.region }), _jsx("td", { className: "px-3 py-3", children: environment.isDefault ? "yes" : "no" })] }, environment.id))) })] })] })] })] }));
};
