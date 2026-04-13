import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/change-management/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/change-management/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
export const ChangeManagementPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const [requests, setRequests] = useState([]);
    const [windows, setWindows] = useState([]);
    const [windowsPage, setWindowsPage] = useState(1);
    const [requestsPage, setRequestsPage] = useState(1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [title, setTitle] = useState("Infrastructure hardening rollout");
    const [summary, setSummary] = useState("Rotate integration tokens and deploy revised policy bundle.");
    const [owner, setOwner] = useState("platform-team");
    const [riskScore, setRiskScore] = useState("55");
    const [maintenanceWindowId, setMaintenanceWindowId] = useState("");
    const loadData = async () => {
        setLoading(true);
        setError("");
        try {
            const [requestsResponse, windowsResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/change-management/requests`),
                apiFetch(`${API_URL}/plugin/change-management/windows`),
            ]);
            if (!requestsResponse.ok) {
                throw new Error(`Failed to load change requests (${requestsResponse.status})`);
            }
            if (!windowsResponse.ok) {
                throw new Error(`Failed to load maintenance windows (${windowsResponse.status})`);
            }
            const requestsJson = (await requestsResponse.json());
            const windowsJson = (await windowsResponse.json());
            const windowsData = windowsJson.data ?? [];
            setRequests(requestsJson.data ?? []);
            setWindows(windowsData);
            if (!maintenanceWindowId && windowsData.length) {
                setMaintenanceWindowId(windowsData[0].id);
            }
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load change management data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void loadData();
    }, []);
    const windowsPageSize = 10;
    const requestsPageSize = 10;
    const windowsTotalPages = Math.max(1, Math.ceil(windows.length / windowsPageSize));
    const safeWindowsPage = Math.min(windowsPage, windowsTotalPages);
    const windowsStart = (safeWindowsPage - 1) * windowsPageSize;
    const pagedWindows = windows.slice(windowsStart, windowsStart + windowsPageSize);
    const requestsTotalPages = Math.max(1, Math.ceil(requests.length / requestsPageSize));
    const safeRequestsPage = Math.min(requestsPage, requestsTotalPages);
    const requestsStart = (safeRequestsPage - 1) * requestsPageSize;
    const pagedRequests = requests.slice(requestsStart, requestsStart + requestsPageSize);
    useEffect(() => {
        if (windowsPage !== safeWindowsPage) {
            setWindowsPage(safeWindowsPage);
        }
    }, [safeWindowsPage, windowsPage]);
    useEffect(() => {
        if (requestsPage !== safeRequestsPage) {
            setRequestsPage(safeRequestsPage);
        }
    }, [requestsPage, safeRequestsPage]);
    const createRequest = async () => {
        const response = await apiFetch(`${API_URL}/plugin/change-management/requests`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                title,
                summary,
                owner,
                riskScore: Number(riskScore),
                maintenanceWindowId: maintenanceWindowId || null,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to create change request (${response.status})`);
        }
        await loadData();
    };
    const submitRequest = async (id) => {
        const response = await apiFetch(`${API_URL}/plugin/change-management/requests/${encodeURIComponent(id)}/submit`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(`Failed to submit change request (${response.status})`);
        }
        await loadData();
    };
    const deployRequest = async (id) => {
        const response = await apiFetch(`${API_URL}/plugin/change-management/requests/${encodeURIComponent(id)}/deploy`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(`Failed to deploy change request (${response.status})`);
        }
        await loadData();
    };
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/change-management" : `/plugins/change-management/${section}`);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Change Management", subtitle: "Track change requests from draft to deploy with maintenance-window visibility." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Change Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "change-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Requests, windows, and lifecycle actions" })] }), _jsxs("button", { type: "button", "data-testid": "change-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Risk thresholds, release gates, and maintenance defaults" })] }), _jsxs("button", { type: "button", "data-testid": "change-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Risk & Approval Gates" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure risk score thresholds and approval criteria before submit/deploy actions." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Maintenance Defaults" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Define default maintenance window selection and deployment constraints by environment." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Change Management tracks controlled change lifecycles from draft through deployment." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Integrations" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Integrates with approval workflows, incident management, and policy gates for safe releases." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Create a change, submit for review, verify maintenance window alignment, then deploy and audit events." })] })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsx(SurfaceCard, { children: _jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsxs("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: ["Route: ", _jsx("code", { children: "/plugins/change-management" })] }), _jsx("button", { type: "button", onClick: () => void loadData(), disabled: loading, className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: loading ? "Refreshing..." : "Refresh" })] }) }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Create Change Request" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("input", { value: title, onChange: (event) => setTitle(event.target.value), placeholder: "Title", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: owner, onChange: (event) => setOwner(event.target.value), placeholder: "Owner", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsx("input", { value: summary, onChange: (event) => setSummary(event.target.value), placeholder: "Summary", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900 md:col-span-2" }), _jsx("input", { value: riskScore, onChange: (event) => setRiskScore(event.target.value), placeholder: "Risk score 0-100", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { value: maintenanceWindowId, onChange: (event) => setMaintenanceWindowId(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "No maintenance window" }), windows.map((window) => (_jsx("option", { value: window.id, children: window.name }, window.id)))] })] }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", onClick: () => void createRequest().catch((requestError) => {
                                                        setError(requestError instanceof Error ? requestError.message : "Failed to create change request");
                                                    }), className: "rounded-lg border border-ink-200 px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-ink-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Create Request" }) })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Maintenance Windows (Calendar)" }), _jsx(TablePagination, { className: "mt-3 text-xs text-ink-500 dark:text-slate-400", totalItems: windows.length, page: safeWindowsPage, pageSize: windowsPageSize, onPageChange: setWindowsPage }), _jsx("div", { className: "mt-3 overflow-x-auto", children: _jsxs("table", { className: "w-full min-w-[640px] text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Name" }), _jsx("th", { className: "px-2 py-2", children: "Start" }), _jsx("th", { className: "px-2 py-2", children: "End" })] }) }), _jsx("tbody", { children: pagedWindows.map((window) => (_jsxs("tr", { className: "border-t border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: window.name }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: window.startsAt }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: window.endsAt })] }, window.id))) })] }) })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Change Requests" }), _jsx(TablePagination, { className: "mt-3 text-xs text-ink-500 dark:text-slate-400", totalItems: requests.length, page: safeRequestsPage, pageSize: requestsPageSize, onPageChange: setRequestsPage }), _jsx("div", { className: "mt-3 overflow-x-auto", children: _jsxs("table", { className: "w-full min-w-[980px] text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Title" }), _jsx("th", { className: "px-2 py-2", children: "Owner" }), _jsx("th", { className: "px-2 py-2", children: "Risk" }), _jsx("th", { className: "px-2 py-2", children: "Status" }), _jsx("th", { className: "px-2 py-2", children: "Events" }), _jsx("th", { className: "px-2 py-2", children: "Actions" })] }) }), _jsx("tbody", { children: pagedRequests.map((request) => (_jsxs("tr", { className: "border-t border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: request.title }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: request.owner }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: request.riskScore }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: request.status }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: request.events?.length ?? 0 }), _jsx("td", { className: "px-2 py-2", children: _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", disabled: request.status !== "draft", onClick: () => void submitRequest(request.id).catch((submitError) => {
                                                                                        setError(submitError instanceof Error ? submitError.message : "Failed to submit request");
                                                                                    }), className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Submit" }), _jsx("button", { type: "button", disabled: request.status !== "submitted" && request.status !== "approved", onClick: () => void deployRequest(request.id).catch((deployError) => {
                                                                                        setError(deployError instanceof Error ? deployError.message : "Failed to deploy request");
                                                                                    }), className: "rounded-md border border-ink-200 px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-ink-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800", children: "Deploy" })] }) })] }, request.id))) })] }) })] })] })) : null] })] })] }));
};
