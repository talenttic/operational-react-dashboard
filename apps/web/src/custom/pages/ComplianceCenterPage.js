import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";
import { useLocation, useNavigate } from "react-router-dom";
const formatComplianceAction = (action) => {
    if (action === "discovery.guardrail.override") {
        return "Discovery guardrail override set";
    }
    if (action === "discovery.guardrail.override_cleared") {
        return "Discovery guardrail override cleared";
    }
    return action;
};
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/compliance/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/compliance/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active ? "border-brand-400 bg-brand-50 text-brand-700" : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
export const ComplianceCenterPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const [events, setEvents] = useState([]);
    const [controls, setControls] = useState([]);
    const [domainFilter, setDomainFilter] = useState("");
    const [queryFilter, setQueryFilter] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [exportResult, setExportResult] = useState("");
    const [eventsPage, setEventsPage] = useState(1);
    const eventsPageSize = 20;
    const secondaryButtonClass = "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
    const loadAll = async () => {
        setLoading(true);
        setError("");
        try {
            const params = new URLSearchParams({ limit: "120" });
            if (domainFilter) {
                params.set("domain", domainFilter);
            }
            if (queryFilter) {
                params.set("query", queryFilter);
            }
            const [eventsResponse, controlsResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/compliance/events?${params.toString()}`),
                apiFetch(`${API_URL}/plugin/compliance/controls?limit=20`),
            ]);
            if (!eventsResponse.ok) {
                throw new Error(`Failed to load compliance events (${eventsResponse.status})`);
            }
            if (!controlsResponse.ok) {
                throw new Error(`Failed to load compliance controls (${controlsResponse.status})`);
            }
            const eventsJson = (await eventsResponse.json());
            const controlsJson = (await controlsResponse.json());
            setEvents(eventsJson.data?.items ?? []);
            setControls(controlsJson.data?.items ?? []);
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load compliance data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void loadAll();
    }, []);
    useEffect(() => {
        void loadAll();
    }, [domainFilter, queryFilter]);
    useEffect(() => {
        setEventsPage(1);
    }, [domainFilter, queryFilter, events.length]);
    const eventsTotalPages = Math.max(1, Math.ceil(events.length / eventsPageSize));
    const safeEventsPage = Math.min(Math.max(eventsPage, 1), eventsTotalPages);
    const eventsStart = (safeEventsPage - 1) * eventsPageSize;
    const pagedEvents = useMemo(() => events.slice(eventsStart, eventsStart + eventsPageSize), [events, eventsStart, eventsPageSize]);
    useEffect(() => {
        if (eventsPage !== safeEventsPage) {
            setEventsPage(safeEventsPage);
        }
    }, [eventsPage, safeEventsPage]);
    const exportReport = async (format) => {
        setExportResult("");
        const response = await apiFetch(`${API_URL}/plugin/compliance/reports/export`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                format,
                filters: {
                    domain: domainFilter,
                    query: queryFilter,
                },
                rowCount: events.length,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to export report (${response.status})`);
        }
        const json = (await response.json());
        setExportResult(`Created ${json.data?.id ?? "report"} -> ${json.data?.fileRef ?? "n/a"}`);
    };
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/compliance" : `/plugins/compliance/${section}`);
    };
    return (_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Audit & Compliance Center", subtitle: "Unified audit explorer with controls status and export metadata." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Compliance Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", "data-testid": "compliance-nav-overview", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Events explorer, controls health, and exports" })] }), _jsxs("button", { type: "button", "data-testid": "compliance-nav-settings", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Retention defaults, export policies, and governance" })] }), _jsxs("button", { type: "button", "data-testid": "compliance-nav-info", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Purpose, integrations, and usage examples" })] })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Retention Controls" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Define default retention windows by domain and preserve required evidence for audits." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Export Governance" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure export approval requirements, destinations, and naming conventions." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Compliance Center unifies operational audit evidence and control health in one workspace." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Integrations" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Integrates with Auth, RBAC, Plugins, and Incident workflows to consolidate audit trails." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Example Usage" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Filter by domain, validate controls, and export evidence package metadata for compliance reporting." })] })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsxs(SurfaceCard, { children: [_jsxs("div", { className: "grid grid-cols-1 gap-3 md:grid-cols-4", children: [_jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200", children: ["Domain", _jsxs("select", { value: domainFilter, onChange: (event) => setDomainFilter(event.target.value), className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "", children: "all" }), _jsx("option", { value: "auth", children: "auth" }), _jsx("option", { value: "admin", children: "admin" }), _jsx("option", { value: "rbac", children: "rbac" }), _jsx("option", { value: "plugin", children: "plugin" }), _jsx("option", { value: "system", children: "system" })] })] }), _jsxs("label", { className: "text-sm text-ink-700 dark:text-slate-200 md:col-span-2", children: ["Query", _jsx("input", { value: queryFilter, onChange: (event) => setQueryFilter(event.target.value), placeholder: "action, detail, source", className: "mt-1 w-full rounded-md border border-ink-200 px-2 py-1 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "flex items-end gap-2", children: _jsx("button", { type: "button", onClick: () => void loadAll(), disabled: loading, className: secondaryButtonClass, children: loading ? "Refreshing..." : "Refresh" }) })] }), _jsxs("div", { className: "mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-600 dark:text-slate-300", children: [_jsx("span", { className: "font-semibold uppercase tracking-[0.18em] text-ink-400 dark:text-slate-500", children: "Quick filters" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => {
                                                            setDomainFilter("admin");
                                                            setQueryFilter("discovery.");
                                                        }, children: "Discovery Studio" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => {
                                                            setDomainFilter("");
                                                            setQueryFilter("");
                                                        }, children: "Clear" })] })] }), _jsxs("div", { className: "grid grid-cols-1 gap-4 xl:grid-cols-2", children: [_jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Controls" }), _jsxs("div", { className: "mt-3 space-y-2", children: [controls.map((control) => (_jsxs("div", { className: "rounded-lg border border-ink-100 p-3 dark:border-slate-800", children: [_jsxs("div", { className: "flex items-center justify-between gap-2", children: [_jsx("p", { className: "text-sm font-semibold text-ink-900 dark:text-white", children: control.name }), _jsx("span", { className: `inline-flex rounded-full px-2 py-1 text-xs font-semibold ${control.status === "healthy"
                                                                                    ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                                                                    : "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"}`, children: control.status })] }), _jsx("p", { className: "mt-1 text-xs text-ink-600 dark:text-slate-300", children: control.detail })] }, control.id))), !controls.length ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No controls found." })) : null] })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Export" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Export creates metadata records that reference generated files." }), _jsxs("div", { className: "mt-3 flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void exportReport("json").catch((exportError) => {
                                                                    setError(exportError instanceof Error ? exportError.message : "Failed to export report");
                                                                }), className: secondaryButtonClass, children: "Export JSON" }), _jsx("button", { type: "button", onClick: () => void exportReport("csv").catch((exportError) => {
                                                                    setError(exportError instanceof Error ? exportError.message : "Failed to export report");
                                                                }), className: secondaryButtonClass, children: "Export CSV" })] }), exportResult ? _jsx("p", { className: "mt-3 text-sm text-emerald-600 dark:text-emerald-300", children: exportResult }) : null] })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Events" }), _jsxs("p", { className: "mt-1 text-sm text-ink-600 dark:text-slate-300", children: ["Route: ", _jsx("code", { children: "/plugins/compliance" })] }), _jsxs("div", { className: "mt-3 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: events.length, page: safeEventsPage, pageSize: eventsPageSize, onPageChange: setEventsPage }), _jsxs("table", { className: "min-w-full text-left text-sm", children: [_jsx("thead", { className: "text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400", children: _jsxs("tr", { children: [_jsx("th", { className: "px-2 py-2", children: "Timestamp" }), _jsx("th", { className: "px-2 py-2", children: "Domain" }), _jsx("th", { className: "px-2 py-2", children: "Action" }), _jsx("th", { className: "px-2 py-2", children: "Actor" }), _jsx("th", { className: "px-2 py-2", children: "Status" }), _jsx("th", { className: "px-2 py-2", children: "Source" })] }) }), _jsxs("tbody", { children: [pagedEvents.map((event) => (_jsxs("tr", { className: "border-t border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: event.timestamp }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: event.domain }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: formatComplianceAction(event.action) }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: event.actor ?? "n/a" }), _jsx("td", { className: "px-2 py-2", children: _jsx("span", { className: `inline-flex rounded-full px-2 py-1 text-xs font-semibold ${event.status === "success"
                                                                                        ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                                                                        : "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300"}`, children: event.status }) }), _jsx("td", { className: "px-2 py-2 text-ink-700 dark:text-slate-200", children: event.source })] }, event.id))), !events.length ? (_jsx("tr", { children: _jsx("td", { className: "px-2 py-4 text-sm text-ink-600 dark:text-slate-300", colSpan: 6, children: "No events matched this filter." }) })) : null] })] })] })] })] })) : null] })] })] }));
};
