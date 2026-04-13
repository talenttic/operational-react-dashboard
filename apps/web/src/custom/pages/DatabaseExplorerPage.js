import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useCan } from "@refinedev/core";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";
const resolveSection = (pathname) => {
    if (pathname.includes("/plugins/database-explorer/settings")) {
        return "settings";
    }
    if (pathname.includes("/plugins/database-explorer/info")) {
        return "info";
    }
    return "overview";
};
const sectionClass = (active) => [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active
        ? "border-brand-400 bg-brand-50 text-brand-700"
        : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
].join(" ");
const statusClass = {
    healthy: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
    failing: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
    untested: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
};
const secondaryButtonClass = "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";
const buildRowFormValues = (columns, row) => columns.reduce((acc, column) => {
    const raw = row ? row[column.name] : "";
    acc[column.name] = raw === null || raw === undefined ? "" : String(raw);
    return acc;
}, {});
const coerceValue = (value) => {
    const trimmed = value.trim();
    if (trimmed === "" || trimmed.toLowerCase() === "null") {
        return null;
    }
    if (trimmed.toLowerCase() === "true") {
        return true;
    }
    if (trimmed.toLowerCase() === "false") {
        return false;
    }
    if (!Number.isNaN(Number(trimmed)) && trimmed !== "") {
        return Number(trimmed);
    }
    if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
            return JSON.parse(trimmed);
        }
        catch {
            return value;
        }
    }
    return value;
};
const formatValue = (value) => {
    if (value === null || value === undefined) {
        return "null";
    }
    if (typeof value === "object") {
        try {
            return JSON.stringify(value);
        }
        catch {
            return String(value);
        }
    }
    return String(value);
};
export const DatabaseExplorerPage = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const activeSection = resolveSection(location.pathname);
    const { data: canCreateConnector } = useCan({ resource: "db.connectors", action: "create" });
    const { data: canDeleteConnector } = useCan({ resource: "db.connectors", action: "delete" });
    const { data: canTestConnector } = useCan({ resource: "db.connectors", action: "test" });
    const { data: canReadExplorer } = useCan({ resource: "db.explorer", action: "read" });
    const { data: canCreateRow } = useCan({ resource: "db.explorer", action: "create" });
    const { data: canUpdateRow } = useCan({ resource: "db.explorer", action: "update" });
    const { data: canDeleteRow } = useCan({ resource: "db.explorer", action: "delete" });
    const [connectors, setConnectors] = useState([]);
    const [tests, setTests] = useState([]);
    const [selectedConnectorId, setSelectedConnectorId] = useState("");
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [explorerLoading, setExplorerLoading] = useState(false);
    const [error, setError] = useState("");
    const [page, setPage] = useState(1);
    const [schemas, setSchemas] = useState([]);
    const [selectedSchema, setSelectedSchema] = useState("");
    const [tables, setTables] = useState([]);
    const [selectedTable, setSelectedTable] = useState("");
    const [columns, setColumns] = useState([]);
    const [rows, setRows] = useState([]);
    const [rowsTotal, setRowsTotal] = useState(0);
    const [rowsPage, setRowsPage] = useState(1);
    const [rowsPageSize] = useState(20);
    const [rowsSortBy, setRowsSortBy] = useState("");
    const [rowsSortDir, setRowsSortDir] = useState("asc");
    const [rowsFilter, setRowsFilter] = useState("");
    const [tableSearch, setTableSearch] = useState("");
    const [rowModalOpen, setRowModalOpen] = useState(false);
    const [rowModalMode, setRowModalMode] = useState("create");
    const [rowFormValues, setRowFormValues] = useState({});
    const [editingRowPk, setEditingRowPk] = useState("");
    const [pendingDeleteRow, setPendingDeleteRow] = useState(null);
    const [pendingDeleteConnector, setPendingDeleteConnector] = useState(null);
    const [mutationBusy, setMutationBusy] = useState(false);
    const [auditEvents, setAuditEvents] = useState([]);
    const [toastMessage, setToastMessage] = useState("");
    const [toastTone, setToastTone] = useState("success");
    const tableExplorerRef = useRef(null);
    const [name, setName] = useState("Local SQLite");
    const [engine, setEngine] = useState("sqlite");
    const [host, setHost] = useState("");
    const [port, setPort] = useState("");
    const [databaseName, setDatabaseName] = useState("");
    const [username, setUsername] = useState("");
    const [path, setPath] = useState("/tmp/refine-sample.db");
    const [password, setPassword] = useState("");
    const [sslMode, setSslMode] = useState("disable");
    const pageSize = 8;
    const selectedConnector = useMemo(() => connectors.find((connector) => connector.id === selectedConnectorId) ?? null, [connectors, selectedConnectorId]);
    const refresh = async () => {
        setLoading(true);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors`);
            if (!response.ok) {
                throw new Error(`Failed to load connectors (${response.status})`);
            }
            const json = (await response.json());
            const list = json.data ?? [];
            setConnectors(list);
            if (!selectedConnectorId && list.length > 0) {
                setSelectedConnectorId(list[0].id);
            }
        }
        catch (refreshError) {
            setError(refreshError instanceof Error ? refreshError.message : "Failed to load connectors");
        }
        finally {
            setLoading(false);
        }
    };
    const loadTests = async (connectorId) => {
        if (!connectorId) {
            setTests([]);
            return;
        }
        try {
            const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test-history?limit=20`);
            if (!response.ok) {
                throw new Error(`Failed to load test history (${response.status})`);
            }
            const json = (await response.json());
            setTests(json.data ?? []);
        }
        catch (testsError) {
            setError(testsError instanceof Error ? testsError.message : "Failed to load test history");
        }
    };
    const loadAuditEvents = async (connectorId) => {
        if (!connectorId) {
            setAuditEvents([]);
            return;
        }
        try {
            const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/audit-events?limit=25`);
            if (!response.ok) {
                throw new Error(`Failed to load audit events (${response.status})`);
            }
            const json = (await response.json());
            setAuditEvents(json.data ?? []);
        }
        catch (auditError) {
            setError(auditError instanceof Error ? auditError.message : "Failed to load audit events");
        }
    };
    const loadSchemas = async (connectorId) => {
        if (!connectorId) {
            setSchemas([]);
            setSelectedSchema("");
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/schemas`);
        if (!response.ok) {
            throw new Error(`Failed to load schemas (${response.status})`);
        }
        const json = (await response.json());
        const loadedSchemas = json.data ?? [];
        setSchemas(loadedSchemas);
        setSelectedSchema((current) => {
            if (current && loadedSchemas.includes(current)) {
                return current;
            }
            return loadedSchemas[0] ?? "";
        });
    };
    const loadTables = async (connectorId, schema) => {
        if (!connectorId || !schema) {
            setTables([]);
            setSelectedTable("");
            return;
        }
        const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables?schema=${encodeURIComponent(schema)}`);
        if (!response.ok) {
            throw new Error(`Failed to load tables (${response.status})`);
        }
        const json = (await response.json());
        const loadedTables = json.data?.tables ?? [];
        setTables(loadedTables);
        setSelectedTable((current) => {
            if (current && loadedTables.includes(current)) {
                return current;
            }
            return loadedTables[0] ?? "";
        });
    };
    const loadTableRows = async (connectorId, schema, table, pageNumber, filter) => {
        if (!connectorId || !schema || !table) {
            setColumns([]);
            setRows([]);
            setRowsTotal(0);
            return;
        }
        const offset = Math.max(0, (pageNumber - 1) * rowsPageSize);
        const columnsResponse = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(table)}/columns?schema=${encodeURIComponent(schema)}`);
        if (!columnsResponse.ok) {
            throw new Error(`Failed to load columns (${columnsResponse.status})`);
        }
        const columnsJson = (await columnsResponse.json());
        const loadedColumns = columnsJson.data?.columns ?? [];
        setColumns(loadedColumns);
        const effectiveSortBy = rowsSortBy || loadedColumns[0]?.name || "";
        if (!rowsSortBy && effectiveSortBy) {
            setRowsSortBy(effectiveSortBy);
        }
        const rowsResponse = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(table)}/rows?schema=${encodeURIComponent(schema)}&limit=${rowsPageSize}&offset=${offset}&sortBy=${encodeURIComponent(effectiveSortBy)}&sortDir=${rowsSortDir}&filter=${encodeURIComponent(filter.trim())}`);
        if (!rowsResponse.ok) {
            throw new Error(`Failed to load rows (${rowsResponse.status})`);
        }
        const rowsJson = (await rowsResponse.json());
        setRows(rowsJson.data?.rows ?? []);
        setRowsTotal(Number(rowsJson.data?.total ?? 0));
    };
    useEffect(() => {
        void refresh();
    }, []);
    useEffect(() => {
        if (selectedConnectorId) {
            void loadTests(selectedConnectorId);
            void loadAuditEvents(selectedConnectorId);
            void (async () => {
                setExplorerLoading(true);
                try {
                    await loadSchemas(selectedConnectorId);
                }
                catch (explorerError) {
                    setError(explorerError instanceof Error ? explorerError.message : "Failed to load explorer");
                }
                finally {
                    setExplorerLoading(false);
                }
            })();
        }
    }, [selectedConnectorId]);
    useEffect(() => {
        if (!selectedConnectorId || !selectedSchema) {
            return;
        }
        void (async () => {
            setExplorerLoading(true);
            try {
                await loadTables(selectedConnectorId, selectedSchema);
            }
            catch (tablesError) {
                setError(tablesError instanceof Error ? tablesError.message : "Failed to load tables");
            }
            finally {
                setExplorerLoading(false);
            }
        })();
    }, [selectedConnectorId, selectedSchema]);
    useEffect(() => {
        if (!selectedConnectorId || !selectedSchema || !selectedTable) {
            return;
        }
        void (async () => {
            setExplorerLoading(true);
            try {
                await loadTableRows(selectedConnectorId, selectedSchema, selectedTable, rowsPage, rowsFilter);
            }
            catch (rowsError) {
                setError(rowsError instanceof Error ? rowsError.message : "Failed to load table rows");
            }
            finally {
                setExplorerLoading(false);
            }
        })();
    }, [selectedConnectorId, selectedSchema, selectedTable, rowsPage, rowsSortBy, rowsSortDir, rowsFilter]);
    useEffect(() => {
        setRowsPage(1);
    }, [selectedTable, selectedSchema, rowsSortBy, rowsFilter]);
    const pagedConnectors = useMemo(() => {
        const totalPages = Math.max(1, Math.ceil(connectors.length / pageSize));
        const safePage = Math.min(Math.max(page, 1), totalPages);
        const start = (safePage - 1) * pageSize;
        return connectors.slice(start, start + pageSize);
    }, [connectors, page]);
    const filteredTables = useMemo(() => {
        const needle = tableSearch.trim().toLowerCase();
        if (!needle) {
            return tables;
        }
        return tables.filter((table) => table.toLowerCase().includes(needle));
    }, [tables, tableSearch]);
    useEffect(() => {
        if (!toastMessage) {
            return;
        }
        const timer = setTimeout(() => setToastMessage(""), 2500);
        return () => clearTimeout(timer);
    }, [toastMessage]);
    const createConnector = async () => {
        setSaving(true);
        setError("");
        try {
            const payload = {
                name,
                engine,
                host: host || null,
                port: port ? Number(port) : null,
                databaseName: databaseName || null,
                username: username || null,
                path: path || null,
                sslMode: sslMode || null,
                password: password || null,
            };
            const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            if (!response.ok) {
                const text = await response.text();
                throw new Error(text || `Failed to create connector (${response.status})`);
            }
            setPassword("");
            await refresh();
            setToastTone("success");
            setToastMessage("Connector created");
        }
        catch (createError) {
            setError(createError instanceof Error ? createError.message : "Failed to create connector");
            setToastTone("error");
            setToastMessage("Connector creation failed");
        }
        finally {
            setSaving(false);
        }
    };
    const testConnector = async (connectorId) => {
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test`, { method: "POST" });
            if (!response.ok) {
                const text = await response.text();
                throw new Error(text || `Connection test failed (${response.status})`);
            }
            await refresh();
            await loadTests(connectorId);
            setToastTone("success");
            setToastMessage("Connection test succeeded");
        }
        catch (testError) {
            setError(testError instanceof Error ? testError.message : "Connection test failed");
            await refresh();
            await loadTests(connectorId);
            setToastTone("error");
            setToastMessage("Connection test failed");
        }
    };
    const deleteConnector = async (connectorId) => {
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`, { method: "DELETE" });
            if (!response.ok) {
                throw new Error(`Failed to delete connector (${response.status})`);
            }
            if (selectedConnectorId === connectorId) {
                setSelectedConnectorId("");
            }
            await refresh();
            setTests([]);
            setSchemas([]);
            setTables([]);
            setColumns([]);
            setRows([]);
            setRowsTotal(0);
            setToastTone("success");
            setToastMessage("Connector deleted");
        }
        catch (deleteError) {
            setError(deleteError instanceof Error ? deleteError.message : "Failed to delete connector");
            setToastTone("error");
            setToastMessage("Connector deletion failed");
        }
    };
    const goToSection = (section) => {
        navigate(section === "overview" ? "/plugins/database-explorer" : `/plugins/database-explorer/${section}`);
    };
    const primaryKeyColumn = useMemo(() => columns.find((column) => column.isPrimaryKey)?.name ?? "", [columns]);
    const reloadRows = async () => {
        if (!selectedConnectorId || !selectedSchema || !selectedTable) {
            return;
        }
        await loadTableRows(selectedConnectorId, selectedSchema, selectedTable, rowsPage, rowsFilter);
        await loadAuditEvents(selectedConnectorId);
    };
    const openCreateRow = () => {
        if (!selectedConnectorId || !selectedSchema || !selectedTable) {
            return;
        }
        setRowFormValues(buildRowFormValues(columns));
        setEditingRowPk("");
        setRowModalMode("create");
        setRowModalOpen(true);
    };
    const openEditRow = (row) => {
        if (!selectedConnectorId || !selectedSchema || !selectedTable || !primaryKeyColumn) {
            return;
        }
        const primaryValue = row[primaryKeyColumn];
        if (primaryValue === null || primaryValue === undefined) {
            setError("Cannot update row without primary key value");
            return;
        }
        setEditingRowPk(String(primaryValue));
        setRowFormValues(buildRowFormValues(columns, row));
        setRowModalMode("edit");
        setRowModalOpen(true);
    };
    const submitRow = async () => {
        if (!selectedConnectorId || !selectedSchema || !selectedTable) {
            return;
        }
        const payload = {};
        for (const column of columns) {
            if (rowModalMode === "edit" && column.name === primaryKeyColumn) {
                continue;
            }
            payload[column.name] = coerceValue(rowFormValues[column.name] ?? "");
        }
        setMutationBusy(true);
        setError("");
        try {
            const url = rowModalMode === "create"
                ? `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(selectedConnectorId)}/tables/${encodeURIComponent(selectedTable)}/rows?schema=${encodeURIComponent(selectedSchema)}`
                : `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(selectedConnectorId)}/tables/${encodeURIComponent(selectedTable)}/rows/${encodeURIComponent(editingRowPk)}?schema=${encodeURIComponent(selectedSchema)}`;
            const response = await apiFetch(url, {
                method: rowModalMode === "create" ? "POST" : "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ values: payload }),
            });
            if (!response.ok) {
                const text = await response.text();
                throw new Error(text || `${rowModalMode === "create" ? "Create" : "Update"} failed (${response.status})`);
            }
            await reloadRows();
            setRowModalOpen(false);
            setRowFormValues({});
            setEditingRowPk("");
            setToastTone("success");
            setToastMessage(rowModalMode === "create" ? "Row created" : "Row updated");
        }
        catch (mutationError) {
            setError(mutationError instanceof Error
                ? mutationError.message
                : rowModalMode === "create"
                    ? "Create failed"
                    : "Update failed");
            setToastTone("error");
            setToastMessage(rowModalMode === "create" ? "Row create failed" : "Row update failed");
        }
        finally {
            setMutationBusy(false);
        }
    };
    const deleteRow = async (row) => {
        if (!selectedConnectorId || !selectedSchema || !selectedTable || !primaryKeyColumn) {
            return;
        }
        const primaryValue = row[primaryKeyColumn];
        if (primaryValue === null || primaryValue === undefined) {
            setError("Cannot delete row without primary key value");
            return;
        }
        setPendingDeleteRow(row);
    };
    const confirmDeleteRow = async () => {
        if (!pendingDeleteRow || !selectedConnectorId || !selectedSchema || !selectedTable || !primaryKeyColumn) {
            setPendingDeleteRow(null);
            return;
        }
        const primaryValue = pendingDeleteRow[primaryKeyColumn];
        if (primaryValue === null || primaryValue === undefined) {
            setPendingDeleteRow(null);
            return;
        }
        setMutationBusy(true);
        setError("");
        try {
            const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(selectedConnectorId)}/tables/${encodeURIComponent(selectedTable)}/rows/${encodeURIComponent(String(primaryValue))}?schema=${encodeURIComponent(selectedSchema)}`, { method: "DELETE" });
            if (!response.ok) {
                const text = await response.text();
                throw new Error(text || `Delete failed (${response.status})`);
            }
            await reloadRows();
            setToastTone("success");
            setToastMessage("Row deleted");
        }
        catch (mutationError) {
            setError(mutationError instanceof Error ? mutationError.message : "Delete failed");
            setToastTone("error");
            setToastMessage("Row delete failed");
        }
        finally {
            setMutationBusy(false);
            setPendingDeleteRow(null);
        }
    };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "space-y-8", children: [_jsx(SectionHeader, { title: "Database Explorer", subtitle: "Manage multiple SQLite/MySQL/Postgres connectors with connectivity diagnostics and guarded table CRUD." }), _jsxs("div", { className: "grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]", children: [_jsxs(SurfaceCard, { className: "p-4", children: [_jsx("h3", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Explorer Menu" }), _jsxs("div", { className: "mt-3 space-y-2", children: [_jsxs("button", { type: "button", onClick: () => goToSection("overview"), className: sectionClass(activeSection === "overview"), "data-testid": "dbex-nav-overview", children: [_jsx("span", { className: "font-semibold", children: "Overview" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Connector inventory and test history" })] }), _jsxs("button", { type: "button", onClick: () => goToSection("settings"), className: sectionClass(activeSection === "settings"), "data-testid": "dbex-nav-settings", children: [_jsx("span", { className: "font-semibold", children: "Settings" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Timeouts, SSL policies, and defaults" })] }), _jsxs("button", { type: "button", onClick: () => goToSection("info"), className: sectionClass(activeSection === "info"), "data-testid": "dbex-nav-info", children: [_jsx("span", { className: "font-semibold", children: "App Info" }), _jsx("span", { className: "mt-1 block text-xs opacity-80", children: "Scope, security notes, and roadmap" })] })] })] }), _jsxs("div", { className: "space-y-6", children: [activeSection === "settings" ? (_jsxs("div", { className: "grid grid-cols-1 gap-4 md:grid-cols-2", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Connection Policies" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Configure global test timeouts, SSL enforcement, and connector naming standards." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Security Defaults" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Enforce encrypted credentials, RBAC role scoping, and audit retention defaults." })] })] })) : null, activeSection === "info" ? (_jsxs("div", { className: "space-y-4", children: [_jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Purpose" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Database Explorer centralizes connector management and read-only table visibility across SQLite, MySQL, and Postgres environments." })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h4", { className: "font-semibold text-ink-900 dark:text-white", children: "Current Scope" }), _jsx("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: "Current scope includes connector CRUD, connection tests, schema/table discovery, paginated row browsing, guarded row mutations, and connector-scoped row audit history." })] })] })) : null, activeSection === "overview" ? (_jsxs(_Fragment, { children: [error ? (_jsx(SurfaceCard, { children: _jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("p", { className: "text-sm text-rose-500", children: error }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void refresh(), children: "Retry" })] }) })) : null, _jsxs(SurfaceCard, { className: "p-5", children: [_jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Create Connector" }), _jsx("button", { type: "button", onClick: () => void refresh(), className: secondaryButtonClass, disabled: loading, "data-testid": "dbex-action-refresh-connectors", children: loading ? "Refreshing..." : "Refresh" })] }), _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2", children: [_jsx("input", { value: name, onChange: (event) => setName(event.target.value), placeholder: "Connector Name", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-name" }), _jsxs("select", { value: engine, onChange: (event) => setEngine(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-select-engine", children: [_jsx("option", { value: "sqlite", children: "sqlite" }), _jsx("option", { value: "mysql", children: "mysql" }), _jsx("option", { value: "postgres", children: "postgres" })] }), engine === "sqlite" ? (_jsx("input", { value: path, onChange: (event) => setPath(event.target.value), placeholder: "/path/to/db.sqlite", className: "rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-path" })) : (_jsxs(_Fragment, { children: [_jsx("input", { value: host, onChange: (event) => setHost(event.target.value), placeholder: "Host", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-host" }), _jsx("input", { value: port, onChange: (event) => setPort(event.target.value), placeholder: engine === "mysql" ? "3306" : "5432", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-port" }), _jsx("input", { value: databaseName, onChange: (event) => setDatabaseName(event.target.value), placeholder: "Database", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-database" }), _jsx("input", { value: username, onChange: (event) => setUsername(event.target.value), placeholder: "Username", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-username" }), _jsx("input", { value: password, onChange: (event) => setPassword(event.target.value), placeholder: "Password", type: "password", className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-password" }), _jsxs("select", { value: sslMode, onChange: (event) => setSslMode(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-select-ssl", children: [_jsx("option", { value: "disable", children: "ssl disabled" }), _jsx("option", { value: "require", children: "ssl require" })] })] }))] }), _jsx("div", { className: "mt-4", children: _jsx("button", { type: "button", onClick: () => void createConnector(), disabled: saving || canCreateConnector?.can === false, className: secondaryButtonClass, "data-testid": "dbex-action-create-connector", children: saving ? "Saving..." : "Create Connector" }) }), canCreateConnector?.can === false ? (_jsx("p", { className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Missing permission: db.connectors:create" })) : null] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Connectors" }), _jsx(TablePagination, { className: "mt-3 mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: connectors.length, page: page, pageSize: pageSize, onPageChange: setPage }), _jsx("div", { className: "overflow-x-auto", children: loading && connectors.length === 0 ? (_jsxs("div", { className: "space-y-2", children: [_jsx("div", { className: "h-4 w-1/3 animate-pulse rounded bg-surface-200 dark:bg-slate-700" }), _jsx("div", { className: "h-24 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" })] })) : connectors.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No connectors configured." })) : (_jsxs("table", { className: "w-full min-w-[860px] border-collapse text-left text-sm", "data-testid": "dbex-table-connectors", children: [_jsx("thead", { children: _jsxs("tr", { className: "border-b border-ink-200 dark:border-slate-700", children: [_jsx("th", { className: "py-2", children: "Name" }), _jsx("th", { className: "py-2", children: "Engine" }), _jsx("th", { className: "py-2", children: "Target" }), _jsx("th", { className: "py-2", children: "Status" }), _jsx("th", { className: "py-2", children: "Last Test" }), _jsx("th", { className: "py-2", children: "Actions" })] }) }), _jsx("tbody", { children: pagedConnectors.map((connector) => {
                                                                        const target = connector.engine === "sqlite"
                                                                            ? connector.path ?? "(missing path)"
                                                                            : `${connector.host ?? "?"}:${connector.port ?? "?"}/${connector.databaseName ?? "?"}`;
                                                                        return (_jsxs("tr", { className: "border-b border-ink-100 dark:border-slate-800", children: [_jsx("td", { className: "py-2", children: connector.name }), _jsx("td", { className: "py-2 uppercase", children: connector.engine }), _jsx("td", { className: "py-2 text-xs text-ink-600 dark:text-slate-300", children: target }), _jsx("td", { className: "py-2", children: _jsx("span", { className: [
                                                                                            "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                                                                                            statusClass[connector.status],
                                                                                        ].join(" "), children: connector.status }) }), _jsx("td", { className: "py-2 text-xs", children: connector.lastTestedAt ? new Date(connector.lastTestedAt).toLocaleString() : "never" }), _jsx("td", { className: "py-2", children: _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => {
                                                                                                    setSelectedConnectorId(connector.id);
                                                                                                    void testConnector(connector.id);
                                                                                                }, disabled: canTestConnector?.can === false, "data-testid": `dbex-connector-test-${connector.id}`, children: "Test" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => {
                                                                                                    setSelectedConnectorId(connector.id);
                                                                                                    tableExplorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                                                                                                }, disabled: canReadExplorer?.can === false, "data-testid": `dbex-connector-explore-${connector.id}`, children: "Explore" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => setPendingDeleteConnector(connector), disabled: canDeleteConnector?.can === false, "data-testid": `dbex-connector-delete-${connector.id}`, children: "Delete" })] }) })] }, connector.id));
                                                                    }) })] })) })] }), _jsx("div", { ref: tableExplorerRef, children: _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Table Explorer" }), canReadExplorer?.can === false ? (_jsx("p", { className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Missing permission: db.explorer:read" })) : null, _jsxs("div", { className: "mt-3 grid grid-cols-1 gap-3 md:grid-cols-4", children: [_jsxs("select", { value: selectedConnectorId, onChange: (event) => setSelectedConnectorId(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-select-connector", children: [_jsx("option", { value: "", children: "Select connector" }), connectors.map((connector) => (_jsx("option", { value: connector.id, children: connector.name }, connector.id)))] }), _jsxs("select", { value: selectedSchema, onChange: (event) => setSelectedSchema(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", disabled: !selectedConnectorId || schemas.length === 0 || canReadExplorer?.can === false, "data-testid": "dbex-select-schema", children: [_jsx("option", { value: "", children: "Select schema" }), schemas.map((schema) => (_jsx("option", { value: schema, children: schema }, schema)))] }), _jsxs("select", { value: selectedTable, onChange: (event) => setSelectedTable(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", disabled: !selectedSchema || tables.length === 0 || canReadExplorer?.can === false, "data-testid": "dbex-select-table", children: [_jsx("option", { value: "", children: "Select table" }), tables.map((table) => (_jsx("option", { value: table, children: table }, table)))] }), _jsxs("div", { className: "flex gap-2", children: [_jsxs("select", { value: rowsSortBy, onChange: (event) => setRowsSortBy(event.target.value), className: "w-full rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", disabled: columns.length === 0, "data-testid": "dbex-select-sort", children: [_jsx("option", { value: "", children: "Sort column" }), columns.map((column) => (_jsx("option", { value: column.name, children: column.name }, column.name)))] }), _jsxs("select", { value: rowsSortDir, onChange: (event) => setRowsSortDir(event.target.value), className: "rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-select-sort-dir", children: [_jsx("option", { value: "asc", children: "ASC" }), _jsx("option", { value: "desc", children: "DESC" })] })] })] }), _jsx("p", { className: "mt-3 text-xs text-ink-500 dark:text-slate-400", children: "Identifier-safe table access with schema validation, protected system table guardrails, and audited row mutations." }), selectedConnectorId && selectedSchema && tables.length === 0 && !explorerLoading ? (_jsxs("div", { className: "mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-200", children: ["No tables found for schema ", _jsx("span", { className: "font-semibold", children: selectedSchema }), ".", selectedConnector?.engine === "sqlite" ? (_jsx("span", { className: "block", children: "Check the SQLite path and ensure the file has tables." })) : null, selectedConnector?.engine === "mysql" || selectedConnector?.engine === "postgres" ? (_jsx("span", { className: "block", children: "Verify the database/schema has tables and the user has `SELECT` access." })) : null] })) : null, _jsxs("div", { className: "mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]", children: [_jsxs("div", { className: "rounded-lg border border-surface-200 p-3 dark:border-slate-700", children: [_jsx("div", { className: "flex items-center justify-between", children: _jsx("p", { className: "text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400", children: "Schemas & Tables" }) }), _jsx("input", { value: tableSearch, onChange: (event) => setTableSearch(event.target.value), placeholder: "Search tables", className: "mt-2 w-full rounded-md border border-ink-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-table-search" }), _jsx("div", { className: "mt-3 space-y-3", children: schemas.length === 0 ? (_jsx("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: "No schemas loaded." })) : (schemas.map((schema) => (_jsxs("div", { children: [_jsx("button", { type: "button", onClick: () => setSelectedSchema(schema), className: [
                                                                                            "w-full rounded-md px-2 py-1 text-left text-sm",
                                                                                            schema === selectedSchema
                                                                                                ? "bg-brand-50 text-brand-700"
                                                                                                : "text-ink-700 hover:bg-surface-50 dark:text-slate-200 dark:hover:bg-slate-800",
                                                                                        ].join(" "), "data-testid": `dbex-schema-${schema}`, children: schema }), schema === selectedSchema ? (_jsx("div", { className: "mt-2 space-y-1 pl-2", children: filteredTables.length === 0 ? (_jsx("p", { className: "text-xs text-ink-500 dark:text-slate-400", children: "No tables found." })) : (filteredTables.map((table) => (_jsx("button", { type: "button", onClick: () => setSelectedTable(table), className: [
                                                                                                "w-full rounded-md px-2 py-1 text-left text-xs",
                                                                                                table === selectedTable
                                                                                                    ? "bg-emerald-50 text-emerald-700"
                                                                                                    : "text-ink-600 hover:bg-surface-50 dark:text-slate-300 dark:hover:bg-slate-800",
                                                                                            ].join(" "), "data-testid": `dbex-table-${table}`, children: table }, table)))) })) : null] }, schema)))) })] }), _jsxs("div", { children: [_jsxs("div", { className: "flex flex-wrap items-center justify-between gap-3", children: [_jsx("input", { value: rowsFilter, onChange: (event) => setRowsFilter(event.target.value), placeholder: "Filter rows (server-side)", className: "min-w-[220px] flex-1 rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", "data-testid": "dbex-input-rows-filter" }), _jsxs("div", { className: "flex flex-wrap gap-2", children: [_jsx("button", { type: "button", onClick: () => void reloadRows(), className: secondaryButtonClass, disabled: explorerLoading || !selectedTable, "data-testid": "dbex-action-rows-refresh", children: "Refresh Rows" }), _jsx("button", { type: "button", onClick: () => openCreateRow(), className: secondaryButtonClass, disabled: mutationBusy || !selectedTable || columns.length === 0 || canCreateRow?.can === false, "data-testid": "dbex-action-row-create", children: "Create Row" })] })] }), canCreateRow?.can === false ? (_jsx("p", { className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Missing permission: db.explorer:create" })) : null, _jsx("p", { className: "mt-2 text-[11px] text-ink-400 dark:text-slate-500", children: "Update/Delete require a table primary key. Protected system tables are blocked." }), _jsx(TablePagination, { className: "mt-3 mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400", totalItems: rowsTotal, page: rowsPage, pageSize: rowsPageSize, onPageChange: setRowsPage }), explorerLoading ? (_jsxs("div", { className: "space-y-2", children: [_jsx("div", { className: "h-4 w-1/3 animate-pulse rounded bg-surface-200 dark:bg-slate-700" }), _jsx("div", { className: "h-24 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" })] })) : rows.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No rows found for current selection." })) : (_jsx("div", { className: "overflow-x-auto", children: _jsxs("table", { className: "w-full min-w-[900px] border-collapse text-left text-sm", "data-testid": "dbex-table-rows", children: [_jsx("thead", { children: _jsxs("tr", { className: "border-b border-ink-200 dark:border-slate-700", children: [columns.map((column) => (_jsx("th", { className: "py-2 pr-3", children: _jsxs("div", { className: "flex flex-col", children: [_jsx("span", { children: column.name }), _jsxs("span", { className: "text-[10px] font-normal text-ink-400 dark:text-slate-500", children: [column.type, column.isPrimaryKey ? " • PK" : ""] })] }) }, column.name))), _jsx("th", { className: "py-2 pr-3", children: "Actions" })] }) }), _jsx("tbody", { children: rows.map((row, rowIndex) => (_jsxs("tr", { className: "border-b border-ink-100 dark:border-slate-800", children: [columns.map((column) => (_jsx("td", { className: "py-2 pr-3 text-xs text-ink-700 dark:text-slate-300", children: formatValue(row[column.name]) }, `${rowIndex}-${column.name}`))), _jsx("td", { className: "py-2 pr-3", children: _jsxs("div", { className: "flex gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => openEditRow(row), disabled: mutationBusy || !primaryKeyColumn || canUpdateRow?.can === false, "data-testid": `dbex-row-edit-${rowIndex}`, children: "Edit" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void deleteRow(row), disabled: mutationBusy || !primaryKeyColumn || canDeleteRow?.can === false, "data-testid": `dbex-row-delete-${rowIndex}`, children: "Delete" })] }) })] }, `row-${rowIndex}`))) })] }) })), (canUpdateRow?.can === false || canDeleteRow?.can === false) ? (_jsx("p", { className: "mt-2 text-xs text-amber-600 dark:text-amber-300", children: "Restricted actions: missing db.explorer:update and/or db.explorer:delete permissions." })) : null] })] })] }) }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Recent Connection Tests" }), _jsx("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: selectedConnectorId ? `Connector: ${selectedConnectorId}` : "Select a connector to inspect test history." }), _jsx("div", { className: "mt-3 space-y-2", children: tests.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No test runs yet." })) : (tests.map((item) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsxs("p", { className: item.success ? "text-emerald-600" : "text-rose-500", children: [item.success ? "Success" : "Failure", " \u2022 ", item.latencyMs, " ms"] }), _jsx("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: item.message }), _jsxs("p", { className: "text-[11px] text-ink-400 dark:text-slate-500", children: [new Date(item.createdAt).toLocaleString(), " ", item.testedByEmail ? `• ${item.testedByEmail}` : ""] })] }, item.id)))) })] }), _jsxs(SurfaceCard, { className: "p-5", children: [_jsx("h3", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Recent Row Audit Events" }), _jsx("p", { className: "mt-1 text-xs text-ink-500 dark:text-slate-400", children: selectedConnectorId
                                                            ? `Connector: ${selectedConnectorId}`
                                                            : "Select a connector to inspect row-level audit events." }), _jsx("div", { className: "mt-3 space-y-2", children: auditEvents.length === 0 ? (_jsx("p", { className: "text-sm text-ink-600 dark:text-slate-300", children: "No row audit events yet." })) : (auditEvents.map((event) => (_jsxs("div", { className: "rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700", children: [_jsxs("p", { className: event.status === "success" ? "text-emerald-600" : "text-rose-500", children: [event.action, " \u2022 ", event.status] }), _jsxs("p", { className: "text-xs text-ink-600 dark:text-slate-300", children: [new Date(event.timestamp).toLocaleString(), " ", event.actorEmail ? `• ${event.actorEmail}` : ""] })] }, event.id)))) })] })] })) : null] })] })] }), rowModalOpen ? (_jsx("div", { className: "fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4", "data-testid": "dbex-row-modal", children: _jsxs("div", { className: "w-full max-w-3xl rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900", children: [_jsxs("div", { className: "flex items-center justify-between gap-3", children: [_jsx("h4", { className: "text-base font-semibold text-ink-900 dark:text-white", children: rowModalMode === "create" ? "Create Row" : "Edit Row" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => setRowModalOpen(false), disabled: mutationBusy, "data-testid": "dbex-row-modal-close", children: "Close" })] }), _jsx("p", { className: "mt-2 text-xs text-ink-500 dark:text-slate-400", children: rowModalMode === "create"
                                ? "Provide values for each column. Empty fields become NULL."
                                : `Editing ${primaryKeyColumn}=${editingRowPk}` }), _jsx("div", { className: "mt-4 grid grid-cols-1 gap-3 md:grid-cols-2", children: columns.map((column) => {
                                const disabled = rowModalMode === "edit" && column.name === primaryKeyColumn;
                                return (_jsxs("label", { className: "text-xs text-ink-600 dark:text-slate-300", children: [_jsxs("span", { className: "mb-1 block", children: [column.name, " ", _jsxs("span", { className: "text-[10px] text-ink-400 dark:text-slate-500", children: ["(", column.type, column.isPrimaryKey ? " • PK" : "", ")"] })] }), _jsx("input", { value: rowFormValues[column.name] ?? "", onChange: (event) => setRowFormValues((prev) => ({ ...prev, [column.name]: event.target.value })), className: "w-full rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900", disabled: disabled, "data-testid": `dbex-row-input-${column.name}` })] }, column.name));
                            }) }), _jsxs("div", { className: "mt-4 flex justify-end gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => setRowModalOpen(false), disabled: mutationBusy, "data-testid": "dbex-row-modal-cancel", children: "Cancel" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void submitRow(), disabled: mutationBusy, "data-testid": "dbex-row-modal-submit", children: mutationBusy ? "Working..." : rowModalMode === "create" ? "Create" : "Update" })] })] }) })) : null, pendingDeleteRow ? (_jsx("div", { className: "fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4", "data-testid": "dbex-row-delete-modal", children: _jsxs("div", { className: "w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900", children: [_jsx("h4", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Delete Row" }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["Delete row ", primaryKeyColumn, "=", String(pendingDeleteRow[primaryKeyColumn] ?? ""), " from ", selectedTable, "?"] }), _jsxs("div", { className: "mt-4 flex justify-end gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => setPendingDeleteRow(null), "data-testid": "dbex-row-delete-cancel", children: "Cancel" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => void confirmDeleteRow(), "data-testid": "dbex-row-delete-confirm", children: "Confirm Delete" })] })] }) })) : null, pendingDeleteConnector ? (_jsx("div", { className: "fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4", "data-testid": "dbex-connector-delete-modal", children: _jsxs("div", { className: "w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900", children: [_jsx("h4", { className: "text-base font-semibold text-ink-900 dark:text-white", children: "Delete Connector" }), _jsxs("p", { className: "mt-2 text-sm text-ink-600 dark:text-slate-300", children: ["Delete connector ", _jsx("span", { className: "font-semibold", children: pendingDeleteConnector.name }), " and its metadata?"] }), _jsxs("div", { className: "mt-4 flex justify-end gap-2", children: [_jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => setPendingDeleteConnector(null), "data-testid": "dbex-connector-delete-cancel", children: "Cancel" }), _jsx("button", { type: "button", className: secondaryButtonClass, onClick: () => {
                                        void deleteConnector(pendingDeleteConnector.id);
                                        setPendingDeleteConnector(null);
                                    }, "data-testid": "dbex-connector-delete-confirm", children: "Confirm Delete" })] })] }) })) : null, toastMessage ? (_jsx("div", { className: [
                    "fixed bottom-4 right-4 z-50 rounded-lg border px-4 py-2 text-sm font-medium shadow-md",
                    toastTone === "success"
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300"
                        : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300",
                ].join(" "), "data-testid": "dbex-toast", children: toastMessage })) : null] }));
};
