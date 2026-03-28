import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
export const IntegrationHubPage = () => {
    const [connectors, setConnectors] = useState([]);
    const [syncRuns, setSyncRuns] = useState([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [newName, setNewName] = useState("New Connector");
    const [newProvider, setNewProvider] = useState("trello");
    const [newBaseUrl, setNewBaseUrl] = useState("");
    const [connectorsPage, setConnectorsPage] = useState(1);
    const [syncRunsPage, setSyncRunsPage] = useState(1);
    const connectorsPageSize = 10;
    const syncRunsPageSize = 10;
    const secondaryButtonClass = "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
    const loadData = async () => {
        setLoading(true);
        setError("");
        try {
            const [connectorsResponse, syncRunsResponse] = await Promise.all([
                apiFetch(`${API_URL}/plugin/integrations/connectors`),
                apiFetch(`${API_URL}/plugin/integrations/sync-runs?limit=20`),
            ]);
            if (!connectorsResponse.ok) {
                throw new Error(`Failed to load connectors (${connectorsResponse.status})`);
            }
            if (!syncRunsResponse.ok) {
                throw new Error(`Failed to load sync runs (${syncRunsResponse.status})`);
            }
            const connectorsJson = (await connectorsResponse.json());
            const syncRunsJson = (await syncRunsResponse.json());
            setConnectors(connectorsJson.data ?? []);
            setSyncRuns(syncRunsJson.data ?? []);
        }
        catch (loadError) {
            setError(loadError instanceof Error ? loadError.message : "Failed to load integration hub data");
        }
        finally {
            setLoading(false);
        }
    };
    useEffect(() => {
        void loadData();
    }, []);
    useEffect(() => {
        setConnectorsPage(1);
    }, [connectors.length]);
    useEffect(() => {
        setSyncRunsPage(1);
    }, [syncRuns.length]);
    const connectorsTotalPages = Math.max(1, Math.ceil(connectors.length / connectorsPageSize));
    const safeConnectorsPage = Math.min(Math.max(connectorsPage, 1), connectorsTotalPages);
    const connectorsStart = (safeConnectorsPage - 1) * connectorsPageSize;
    const pagedConnectors = connectors.slice(connectorsStart, connectorsStart + connectorsPageSize);
    const syncRunsTotalPages = Math.max(1, Math.ceil(syncRuns.length / syncRunsPageSize));
    const safeSyncRunsPage = Math.min(Math.max(syncRunsPage, 1), syncRunsTotalPages);
    const syncRunsStart = (safeSyncRunsPage - 1) * syncRunsPageSize;
    const pagedSyncRuns = syncRuns.slice(syncRunsStart, syncRunsStart + syncRunsPageSize);
    const createConnector = async () => {
        const response = await apiFetch(`${API_URL}/plugin/integrations/connectors`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                name: newName,
                provider: newProvider,
                baseUrl: newBaseUrl || null,
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to create connector (${response.status})`);
        }
        await loadData();
    };
    const updateConnector = async (connector) => {
        const response = await apiFetch(`${API_URL}/plugin/integrations/connectors/${encodeURIComponent(connector.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                baseUrl: connector.baseUrl ?? "",
            }),
        });
        if (!response.ok) {
            throw new Error(`Failed to update connector (${response.status})`);
        }
        await loadData();
    };
    const testConnector = async (connectorId) => {
        const response = await apiFetch(`${API_URL}/plugin/integrations/connectors/${encodeURIComponent(connectorId)}/test`, {
            method: "POST",
        });
        if (!response.ok) {
            throw new Error(`Failed to test connector (${response.status})`);
        }
        await loadData();
    };
    return (_jsxs("div", { className: "space-y-6", children: [_jsx(SectionHeader, { title: "Integration Hub", subtitle: "Connector inventory, status tracking, and connection diagnostics for Trello, AI/RAG, InDesign, and Canto." }), error ? (_jsx(SurfaceCard, { children: _jsx("p", { className: "text-sm text-rose-500", children: error }) })) : null, _jsx(SurfaceCard, { children: _jsxs("div", { className: "flex items-center justify-between gap-4", children: [_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "Manage connector definitions and run connectivity checks before pipeline execution." }), _jsx("button", { type: "button", onClick: () => void loadData(), disabled: loading, className: secondaryButtonClass, children: loading ? "Refreshing..." : "Refresh" })] }) }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Create Connector" }), _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-3", children: [_jsx("input", { value: newName, onChange: (event) => setNewName(event.target.value), placeholder: "Connector name", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" }), _jsxs("select", { value: newProvider, onChange: (event) => setNewProvider(event.target.value), className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900", children: [_jsx("option", { value: "trello", children: "trello" }), _jsx("option", { value: "rag", children: "rag" }), _jsx("option", { value: "indesign", children: "indesign" }), _jsx("option", { value: "canto", children: "canto" })] }), _jsx("input", { value: newBaseUrl, onChange: (event) => setNewBaseUrl(event.target.value), placeholder: "https://...", className: "rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900" })] }), _jsx("div", { className: "mt-3", children: _jsx("button", { type: "button", onClick: () => void createConnector().catch((createError) => {
                                setError(createError instanceof Error ? createError.message : "Failed to create connector");
                            }), className: secondaryButtonClass, children: "Create" }) })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Connectors" }), _jsxs("div", { className: "mt-4 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: connectors.length, page: safeConnectorsPage, pageSize: connectorsPageSize, onPageChange: setConnectorsPage }), _jsxs("table", { className: "w-full min-w-[900px] border-collapse text-left text-sm", children: [_jsx("thead", { children: _jsxs("tr", { className: "border-b border-ink-200 dark:border-slate-700", children: [_jsx("th", { className: "py-2", children: "Name" }), _jsx("th", { className: "py-2", children: "Provider" }), _jsx("th", { className: "py-2", children: "Status" }), _jsx("th", { className: "py-2", children: "Base URL" }), _jsx("th", { className: "py-2", children: "Last Tested" }), _jsx("th", { className: "py-2", children: "Actions" })] }) }), _jsx("tbody", { children: pagedConnectors.map((connector) => (_jsxs("tr", { className: "border-b border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "py-2", children: connector.name }), _jsx("td", { className: "py-2", children: connector.provider }), _jsx("td", { className: "py-2", children: connector.status }), _jsx("td", { className: "py-2", children: _jsx("input", { value: connector.baseUrl ?? "", onChange: (event) => {
                                                            setConnectors((prev) => prev.map((item) => item.id === connector.id ? { ...item, baseUrl: event.target.value } : item));
                                                        }, className: "w-full rounded-md border border-ink-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900" }) }), _jsx("td", { className: "py-2", children: connector.lastTestedAt ?? "never" }), _jsx("td", { className: "py-2", children: _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void updateConnector(connector).catch((updateError) => {
                                                                    setError(updateError instanceof Error ? updateError.message : "Failed to update connector");
                                                                }), className: "rounded-md border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-surface-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800", children: "Save" }), _jsx("button", { type: "button", onClick: () => void testConnector(connector.id).catch((testError) => {
                                                                    setError(testError instanceof Error ? testError.message : "Failed to test connector");
                                                                }), className: "rounded-md border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-surface-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800", children: "Test" })] }) })] }, connector.id))) })] })] })] }), _jsxs(SurfaceCard, { children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Recent Sync Runs" }), _jsxs("div", { className: "mt-4 overflow-x-auto", children: [_jsx(TablePagination, { className: "mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: syncRuns.length, page: safeSyncRunsPage, pageSize: syncRunsPageSize, onPageChange: setSyncRunsPage }), _jsxs("table", { className: "w-full min-w-[860px] border-collapse text-left text-sm", children: [_jsx("thead", { children: _jsxs("tr", { className: "border-b border-ink-200 dark:border-slate-700", children: [_jsx("th", { className: "py-2", children: "Run ID" }), _jsx("th", { className: "py-2", children: "Connector" }), _jsx("th", { className: "py-2", children: "Status" }), _jsx("th", { className: "py-2", children: "Detail" }), _jsx("th", { className: "py-2", children: "Created At" })] }) }), _jsx("tbody", { children: pagedSyncRuns.map((run) => (_jsxs("tr", { className: "border-b border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "py-2", children: run.id }), _jsx("td", { className: "py-2", children: run.connectorProvider }), _jsx("td", { className: "py-2", children: run.status }), _jsx("td", { className: "py-2", children: run.detail ?? "-" }), _jsx("td", { className: "py-2", children: run.createdAt })] }, run.id))) })] })] })] })] }));
};
