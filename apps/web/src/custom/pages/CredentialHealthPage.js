import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/credentials/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/credentials/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
const statusLabel = {
    healthy: "Healthy",
    expiring_soon: "Expires Soon",
    expired: "Expired",
    stale_rotation: "Stale Rotation",
};
const statusClass = {
    healthy: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    expiring_soon: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    expired: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
    stale_rotation: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
};
export const CredentialHealthPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [itemsPage, setItemsPage] = useState(1);
    const itemsPageSize = 12;
    const secondaryButtonClass = "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
    const refresh = async () => {
        setLoading(true);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/credentials/health`);
            if (!response.ok) {
                throw new Error(`Failed to load credential health (${response.status})`);
            }
            const json = (await response.json());
            setData(json.data ?? null);
        }
        catch (refreshError) {
            setError(refreshError instanceof Error
                ? refreshError.message
                : "Failed to load credential health data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void refresh();
    }, []);
    useEffect(() => {
        setItemsPage(1);
    }, [data?.items?.length]);
    const totalItems = data?.items?.length ?? 0;
    const itemsTotalPages = Math.max(1, Math.ceil(totalItems / itemsPageSize));
    const safeItemsPage = Math.min(Math.max(itemsPage, 1), itemsTotalPages);
    const itemsStart = (safeItemsPage - 1) * itemsPageSize;
    const pagedItems = (data?.items ?? []).slice(itemsStart, itemsStart + itemsPageSize);
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/credentials" : `/plugins/credentials/${section}`);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Secrets & Credential Health", subtitle: "Metadata-only credential inventory with expiry and rotation risk visibility." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Credentials Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "credentials-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Risk summary, metadata controls, and inventory" })] }), _jsxs("button", { type: "button", "data-testid": "credentials-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Rotation policy defaults and ownership standards" })] }), _jsxs("button", { type: "button", "data-testid": "credentials-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Rotation Policy Defaults" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Define target rotation windows and stale thresholds by provider or credential class." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Ownership & Escalation" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure owner requirements and escalation behavior for expiring or unowned credentials." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Credential Health provides non-secret governance visibility for access and rotation risk." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Integrations" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Integrates with notification, incident, and compliance flows to surface and route secret risk." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Review expiring credentials, assign ownership, and trigger change windows for safe rotations." })] })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsxs(SurfaceCard, { children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "This page stores only metadata for governance. Secret values are never persisted." }), _jsx("button", { type: "button", onClick: () => void refresh(), disabled: loading, className: secondaryButtonClass, children: loading ? "Refreshing..." : "Refresh" })] }), _jsxs("p", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: ["Open this page at ", _jsx("code", { children: "/plugins/credentials" }), "."] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5", children: [_jsxs(SurfaceCard, { children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Total" }), _jsx("p", { className: "mt-1 text-2xl font-semibold text-ink-900 dark:text-white", children: data?.summary.total ?? 0 })] }), _jsxs(SurfaceCard, { children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Healthy" }), _jsx("p", { className: "mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-300", children: data?.summary.healthy ?? 0 })] }), _jsxs(SurfaceCard, { children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Expires Soon" }), _jsx("p", { className: "mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-300", children: data?.summary.expiringSoon ?? 0 })] }), _jsxs(SurfaceCard, { children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Expired" }), _jsx("p", { className: "mt-1 text-2xl font-semibold text-rose-600 dark:text-rose-300", children: data?.summary.expired ?? 0 })] }), _jsxs(SurfaceCard, { children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Stale Rotation" }), _jsx("p", { className: "mt-1 text-2xl font-semibold text-orange-600 dark:text-orange-300", children: data?.summary.staleRotation ?? 0 })] })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Inventory" }), data?.items?.length ? (_jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: totalItems, page: safeItemsPage, pageSize: itemsPageSize, onPageChange: setItemsPage }), _jsxs("table", { className: "min-w-full text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Name" }), _jsx("th", { className: "px-2 py-2", children: "Provider" }), _jsx("th", { className: "px-2 py-2", children: "Owner" }), _jsx("th", { className: "px-2 py-2", children: "Expires" }), _jsx("th", { className: "px-2 py-2", children: "Last Rotated" }), _jsx("th", { className: "px-2 py-2", children: "Risk" })] }) }), _jsx("tbody", { children: pagedItems.map((item) => (_jsxs("tr", { className: "border-t border-ink-100 text-ink-700 dark:border-slate-800 dark:text-slate-200", children: [_jsx("td", { className: "px-2 py-2 font-medium", children: item.name }), _jsx("td", { className: "px-2 py-2", children: item.provider }), _jsx("td", { className: "px-2 py-2", children: item.owner }), _jsx("td", { className: "px-2 py-2", children: item.expiresAt ?? "n/a" }), _jsx("td", { className: "px-2 py-2", children: item.lastRotatedAt ?? "n/a" }), _jsx("td", { className: "px-2 py-2", children: _jsx("span", { className: `inline-flex rounded-full px-2 py-1 text-xs font-semibold ${statusClass[item.status]}`, children: statusLabel[item.status] }) })] }, item.id))) })] })] })) : (_jsx("p", { className: "mt-3 text-sm text-ink-600 dark:text-slate-300", children: "No credential metadata found yet." }))] })] })) : null] })] })] }));
};
