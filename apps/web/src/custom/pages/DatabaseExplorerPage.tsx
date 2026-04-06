import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useCan } from "@refinedev/core";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";

type Engine = "sqlite" | "mysql" | "postgres";

type Connector = {
  id: string;
  name: string;
  engine: Engine;
  host: string | null;
  port: number | null;
  databaseName: string | null;
  username: string | null;
  path: string | null;
  sslMode: string | null;
  status: "untested" | "healthy" | "failing";
  lastTestedAt: string | null;
  lastTestMessage: string | null;
};

type ConnectorTest = {
  id: string;
  connectorId: string;
  success: boolean;
  latencyMs: number;
  message: string;
  testedByEmail: string | null;
  createdAt: string;
};

type TableColumn = {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
};

type DatabaseAuditEvent = {
  id: string;
  timestamp: string;
  action: "db.row.created" | "db.row.updated" | "db.row.deleted";
  status: "success" | "failure";
  actorEmail: string | null;
  sourceIp: string;
  payload: Record<string, unknown>;
};

type PageSection = "overview" | "settings" | "info";

const resolveSection = (pathname: string): PageSection => {
  if (pathname.includes("/plugins/database-explorer/settings")) {
    return "settings";
  }
  if (pathname.includes("/plugins/database-explorer/info")) {
    return "info";
  }
  return "overview";
};

const sectionClass = (active: boolean): string =>
  [
    "w-full rounded-xl border px-3 py-2 text-left text-sm",
    active
      ? "border-brand-400 bg-brand-50 text-brand-700"
      : "border-surface-200 text-ink-700 dark:border-slate-700 dark:text-slate-200",
  ].join(" ");

const statusClass: Record<Connector["status"], string> = {
  healthy: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  failing: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  untested: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
};

const secondaryButtonClass =
  "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

const buildRowFormValues = (
  columns: TableColumn[],
  row?: Record<string, unknown>,
): Record<string, string> =>
  columns.reduce<Record<string, string>>((acc, column) => {
    const raw = row ? row[column.name] : "";
    acc[column.name] = raw === null || raw === undefined ? "" : String(raw);
    return acc;
  }, {});

const coerceValue = (value: string): unknown => {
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
      return JSON.parse(trimmed) as unknown;
    } catch {
      return value;
    }
  }
  return value;
};

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined) {
    return "null";
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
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

  const [connectors, setConnectors] = useState<Connector[]>([]);
  const [tests, setTests] = useState<ConnectorTest[]>([]);
  const [selectedConnectorId, setSelectedConnectorId] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [explorerLoading, setExplorerLoading] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);

  const [schemas, setSchemas] = useState<string[]>([]);
  const [selectedSchema, setSelectedSchema] = useState("");
  const [tables, setTables] = useState<string[]>([]);
  const [selectedTable, setSelectedTable] = useState("");
  const [columns, setColumns] = useState<TableColumn[]>([]);
  const [rows, setRows] = useState<Array<Record<string, unknown>>>([]);
  const [rowsTotal, setRowsTotal] = useState(0);
  const [rowsPage, setRowsPage] = useState(1);
  const [rowsPageSize] = useState(20);
  const [rowsSortBy, setRowsSortBy] = useState("");
  const [rowsSortDir, setRowsSortDir] = useState<"asc" | "desc">("asc");
  const [rowsFilter, setRowsFilter] = useState("");
  const [tableSearch, setTableSearch] = useState("");
  const [rowModalOpen, setRowModalOpen] = useState(false);
  const [rowModalMode, setRowModalMode] = useState<"create" | "edit">("create");
  const [rowFormValues, setRowFormValues] = useState<Record<string, string>>({});
  const [editingRowPk, setEditingRowPk] = useState("");
  const [pendingDeleteRow, setPendingDeleteRow] = useState<Record<string, unknown> | null>(null);
  const [pendingDeleteConnector, setPendingDeleteConnector] = useState<Connector | null>(null);
  const [mutationBusy, setMutationBusy] = useState(false);
  const [auditEvents, setAuditEvents] = useState<DatabaseAuditEvent[]>([]);
  const [toastMessage, setToastMessage] = useState("");
  const [toastTone, setToastTone] = useState<"success" | "error">("success");
  const tableExplorerRef = useRef<HTMLDivElement | null>(null);

  const [name, setName] = useState("Local SQLite");
  const [engine, setEngine] = useState<Engine>("sqlite");
  const [host, setHost] = useState("");
  const [port, setPort] = useState("");
  const [databaseName, setDatabaseName] = useState("");
  const [username, setUsername] = useState("");
  const [path, setPath] = useState("/tmp/refine-sample.db");
  const [password, setPassword] = useState("");
  const [sslMode, setSslMode] = useState("disable");

  const pageSize = 8;
  const selectedConnector = useMemo(
    () => connectors.find((connector) => connector.id === selectedConnectorId) ?? null,
    [connectors, selectedConnectorId],
  );

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/database-explorer/connectors`);
      if (!response.ok) {
        throw new Error(`Failed to load connectors (${response.status})`);
      }
      const json = (await response.json()) as { data?: Connector[] };
      const list = json.data ?? [];
      setConnectors(list);
      if (!selectedConnectorId && list.length > 0) {
        setSelectedConnectorId(list[0].id);
      }
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to load connectors");
    } finally {
      setLoading(false);
    }
  };

  const loadTests = async (connectorId: string) => {
    if (!connectorId) {
      setTests([]);
      return;
    }
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test-history?limit=20`,
      );
      if (!response.ok) {
        throw new Error(`Failed to load test history (${response.status})`);
      }
      const json = (await response.json()) as { data?: ConnectorTest[] };
      setTests(json.data ?? []);
    } catch (testsError) {
      setError(testsError instanceof Error ? testsError.message : "Failed to load test history");
    }
  };

  const loadAuditEvents = async (connectorId: string) => {
    if (!connectorId) {
      setAuditEvents([]);
      return;
    }
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/audit-events?limit=25`,
      );
      if (!response.ok) {
        throw new Error(`Failed to load audit events (${response.status})`);
      }
      const json = (await response.json()) as { data?: DatabaseAuditEvent[] };
      setAuditEvents(json.data ?? []);
    } catch (auditError) {
      setError(auditError instanceof Error ? auditError.message : "Failed to load audit events");
    }
  };

  const loadSchemas = async (connectorId: string) => {
    if (!connectorId) {
      setSchemas([]);
      setSelectedSchema("");
      return;
    }

    const response = await apiFetch(
      `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/schemas`,
    );
    if (!response.ok) {
      throw new Error(`Failed to load schemas (${response.status})`);
    }

    const json = (await response.json()) as { data?: string[] };
    const loadedSchemas = json.data ?? [];
    setSchemas(loadedSchemas);
    setSelectedSchema((current) => {
      if (current && loadedSchemas.includes(current)) {
        return current;
      }
      return loadedSchemas[0] ?? "";
    });
  };

  const loadTables = async (connectorId: string, schema: string) => {
    if (!connectorId || !schema) {
      setTables([]);
      setSelectedTable("");
      return;
    }

    const response = await apiFetch(
      `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables?schema=${encodeURIComponent(schema)}`,
    );
    if (!response.ok) {
      throw new Error(`Failed to load tables (${response.status})`);
    }

    const json = (await response.json()) as { data?: { tables?: string[] } };
    const loadedTables = json.data?.tables ?? [];
    setTables(loadedTables);
    setSelectedTable((current) => {
      if (current && loadedTables.includes(current)) {
        return current;
      }
      return loadedTables[0] ?? "";
    });
  };

  const loadTableRows = async (
    connectorId: string,
    schema: string,
    table: string,
    pageNumber: number,
    filter: string,
  ) => {
    if (!connectorId || !schema || !table) {
      setColumns([]);
      setRows([]);
      setRowsTotal(0);
      return;
    }

    const offset = Math.max(0, (pageNumber - 1) * rowsPageSize);

    const columnsResponse = await apiFetch(
      `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(table)}/columns?schema=${encodeURIComponent(schema)}`,
    );
    if (!columnsResponse.ok) {
      throw new Error(`Failed to load columns (${columnsResponse.status})`);
    }
    const columnsJson = (await columnsResponse.json()) as {
      data?: { columns?: TableColumn[] };
    };
    const loadedColumns = columnsJson.data?.columns ?? [];
    setColumns(loadedColumns);

    const effectiveSortBy = rowsSortBy || loadedColumns[0]?.name || "";
    if (!rowsSortBy && effectiveSortBy) {
      setRowsSortBy(effectiveSortBy);
    }

    const rowsResponse = await apiFetch(
      `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/tables/${encodeURIComponent(table)}/rows?schema=${encodeURIComponent(schema)}&limit=${rowsPageSize}&offset=${offset}&sortBy=${encodeURIComponent(effectiveSortBy)}&sortDir=${rowsSortDir}&filter=${encodeURIComponent(filter.trim())}`,
    );
    if (!rowsResponse.ok) {
      throw new Error(`Failed to load rows (${rowsResponse.status})`);
    }
    const rowsJson = (await rowsResponse.json()) as {
      data?: { rows?: Array<Record<string, unknown>>; total?: number };
    };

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
        } catch (explorerError) {
          setError(explorerError instanceof Error ? explorerError.message : "Failed to load explorer");
        } finally {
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
      } catch (tablesError) {
        setError(tablesError instanceof Error ? tablesError.message : "Failed to load tables");
      } finally {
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
      } catch (rowsError) {
        setError(rowsError instanceof Error ? rowsError.message : "Failed to load table rows");
      } finally {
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
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Failed to create connector");
      setToastTone("error");
      setToastMessage("Connector creation failed");
    } finally {
      setSaving(false);
    }
  };

  const testConnector = async (connectorId: string) => {
    setError("");
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}/test`,
        { method: "POST" },
      );
      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Connection test failed (${response.status})`);
      }
      await refresh();
      await loadTests(connectorId);
      setToastTone("success");
      setToastMessage("Connection test succeeded");
    } catch (testError) {
      setError(testError instanceof Error ? testError.message : "Connection test failed");
      await refresh();
      await loadTests(connectorId);
      setToastTone("error");
      setToastMessage("Connection test failed");
    }
  };

  const deleteConnector = async (connectorId: string) => {
    setError("");
    try {
      const response = await apiFetch(
        `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(connectorId)}`,
        { method: "DELETE" },
      );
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
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete connector");
      setToastTone("error");
      setToastMessage("Connector deletion failed");
    }
  };

  const goToSection = (section: PageSection) => {
    navigate(
      section === "overview" ? "/plugins/database-explorer" : `/plugins/database-explorer/${section}`,
    );
  };

  const primaryKeyColumn = useMemo(
    () => columns.find((column) => column.isPrimaryKey)?.name ?? "",
    [columns],
  );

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

  const openEditRow = (row: Record<string, unknown>) => {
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
    const payload: Record<string, unknown> = {};
    for (const column of columns) {
      if (rowModalMode === "edit" && column.name === primaryKeyColumn) {
        continue;
      }
      payload[column.name] = coerceValue(rowFormValues[column.name] ?? "");
    }

    setMutationBusy(true);
    setError("");
    try {
      const url =
        rowModalMode === "create"
          ? `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(selectedConnectorId)}/tables/${encodeURIComponent(selectedTable)}/rows?schema=${encodeURIComponent(selectedSchema)}`
          : `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(selectedConnectorId)}/tables/${encodeURIComponent(selectedTable)}/rows/${encodeURIComponent(editingRowPk)}?schema=${encodeURIComponent(selectedSchema)}`;
      const response = await apiFetch(url, {
        method: rowModalMode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ values: payload }),
      });
      if (!response.ok) {
        const text = await response.text();
        throw new Error(
          text || `${rowModalMode === "create" ? "Create" : "Update"} failed (${response.status})`,
        );
      }
      await reloadRows();
      setRowModalOpen(false);
      setRowFormValues({});
      setEditingRowPk("");
      setToastTone("success");
      setToastMessage(rowModalMode === "create" ? "Row created" : "Row updated");
    } catch (mutationError) {
      setError(
        mutationError instanceof Error
          ? mutationError.message
          : rowModalMode === "create"
            ? "Create failed"
            : "Update failed",
      );
      setToastTone("error");
      setToastMessage(rowModalMode === "create" ? "Row create failed" : "Row update failed");
    } finally {
      setMutationBusy(false);
    }
  };

  const deleteRow = async (row: Record<string, unknown>) => {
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
      const response = await apiFetch(
        `${API_URL}/plugin/database-explorer/connectors/${encodeURIComponent(selectedConnectorId)}/tables/${encodeURIComponent(selectedTable)}/rows/${encodeURIComponent(String(primaryValue))}?schema=${encodeURIComponent(selectedSchema)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const text = await response.text();
        throw new Error(text || `Delete failed (${response.status})`);
      }
      await reloadRows();
      setToastTone("success");
      setToastMessage("Row deleted");
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : "Delete failed");
      setToastTone("error");
      setToastMessage("Row delete failed");
    } finally {
      setMutationBusy(false);
      setPendingDeleteRow(null);
    }
  };

  return (
    <>
    <div className="space-y-8">
      <SectionHeader
        title="Database Explorer"
        subtitle="Manage multiple SQLite/MySQL/Postgres connectors with connectivity diagnostics and guarded table CRUD."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <SurfaceCard className="p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
            Explorer Menu
          </h3>
          <div className="mt-3 space-y-2">
            <button
              type="button"
              onClick={() => goToSection("overview")}
              className={sectionClass(activeSection === "overview")}
              data-testid="dbex-nav-overview"
            >
              <span className="font-semibold">Overview</span>
              <span className="mt-1 block text-xs opacity-80">Connector inventory and test history</span>
            </button>
            <button
              type="button"
              onClick={() => goToSection("settings")}
              className={sectionClass(activeSection === "settings")}
              data-testid="dbex-nav-settings"
            >
              <span className="font-semibold">Settings</span>
              <span className="mt-1 block text-xs opacity-80">Timeouts, SSL policies, and defaults</span>
            </button>
            <button
              type="button"
              onClick={() => goToSection("info")}
              className={sectionClass(activeSection === "info")}
              data-testid="dbex-nav-info"
            >
              <span className="font-semibold">App Info</span>
              <span className="mt-1 block text-xs opacity-80">Scope, security notes, and roadmap</span>
            </button>
          </div>
        </SurfaceCard>

        <div className="space-y-6">
          {activeSection === "settings" ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Connection Policies</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Configure global test timeouts, SSL enforcement, and connector naming standards.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Security Defaults</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Enforce encrypted credentials, RBAC role scoping, and audit retention defaults.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "info" ? (
            <div className="space-y-4">
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Purpose</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Database Explorer centralizes connector management and read-only table visibility across
                  SQLite, MySQL, and Postgres environments.
                </p>
              </SurfaceCard>
              <SurfaceCard className="p-5">
                <h4 className="font-semibold text-ink-900 dark:text-white">Current Scope</h4>
                <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
                  Current scope includes connector CRUD, connection tests, schema/table discovery, paginated
                  row browsing, guarded row mutations, and connector-scoped row audit history.
                </p>
              </SurfaceCard>
            </div>
          ) : null}

          {activeSection === "overview" ? (
            <>
              {error ? (
                <SurfaceCard>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="text-sm text-rose-500">{error}</p>
                    <button
                      type="button"
                      className={secondaryButtonClass}
                      onClick={() => void refresh()}
                    >
                      Retry
                    </button>
                  </div>
                </SurfaceCard>
              ) : null}

              <SurfaceCard className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-base font-semibold text-ink-900 dark:text-white">Create Connector</h3>
                  <button
                    type="button"
                    onClick={() => void refresh()}
                    className={secondaryButtonClass}
                    disabled={loading}
                    data-testid="dbex-action-refresh-connectors"
                  >
                    {loading ? "Refreshing..." : "Refresh"}
                  </button>
                </div>
                <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Connector Name"
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    data-testid="dbex-input-name"
                  />
                  <select
                    value={engine}
                    onChange={(event) => setEngine(event.target.value as Engine)}
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    data-testid="dbex-select-engine"
                  >
                    <option value="sqlite">sqlite</option>
                    <option value="mysql">mysql</option>
                    <option value="postgres">postgres</option>
                  </select>
                  {engine === "sqlite" ? (
                    <input
                      value={path}
                      onChange={(event) => setPath(event.target.value)}
                      placeholder="/path/to/db.sqlite"
                      className="rounded-md border border-ink-200 px-3 py-2 text-sm md:col-span-2 dark:border-slate-700 dark:bg-slate-900"
                      data-testid="dbex-input-path"
                    />
                  ) : (
                    <>
                      <input
                        value={host}
                        onChange={(event) => setHost(event.target.value)}
                        placeholder="Host"
                        className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        data-testid="dbex-input-host"
                      />
                      <input
                        value={port}
                        onChange={(event) => setPort(event.target.value)}
                        placeholder={engine === "mysql" ? "3306" : "5432"}
                        className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        data-testid="dbex-input-port"
                      />
                      <input
                        value={databaseName}
                        onChange={(event) => setDatabaseName(event.target.value)}
                        placeholder="Database"
                        className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        data-testid="dbex-input-database"
                      />
                      <input
                        value={username}
                        onChange={(event) => setUsername(event.target.value)}
                        placeholder="Username"
                        className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        data-testid="dbex-input-username"
                      />
                      <input
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        placeholder="Password"
                        type="password"
                        className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        data-testid="dbex-input-password"
                      />
                      <select
                        value={sslMode}
                        onChange={(event) => setSslMode(event.target.value)}
                        className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        data-testid="dbex-select-ssl"
                      >
                        <option value="disable">ssl disabled</option>
                        <option value="require">ssl require</option>
                      </select>
                    </>
                  )}
                </div>
                <div className="mt-4">
                  <button
                    type="button"
                    onClick={() => void createConnector()}
                    disabled={saving || canCreateConnector?.can === false}
                    className={secondaryButtonClass}
                    data-testid="dbex-action-create-connector"
                  >
                    {saving ? "Saving..." : "Create Connector"}
                  </button>
                </div>
                {canCreateConnector?.can === false ? (
                  <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                    Missing permission: db.connectors:create
                  </p>
                ) : null}
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Connectors</h3>
                <TablePagination
                  className="mt-3 mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
                  totalItems={connectors.length}
                  page={page}
                  pageSize={pageSize}
                  onPageChange={setPage}
                />
                <div className="overflow-x-auto">
                  {loading && connectors.length === 0 ? (
                    <div className="space-y-2">
                      <div className="h-4 w-1/3 animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                      <div className="h-24 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                    </div>
                  ) : connectors.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No connectors configured.</p>
                  ) : (
                    <table className="w-full min-w-[860px] border-collapse text-left text-sm" data-testid="dbex-table-connectors">
                      <thead>
                        <tr className="border-b border-ink-200 dark:border-slate-700">
                          <th className="py-2">Name</th>
                          <th className="py-2">Engine</th>
                          <th className="py-2">Target</th>
                          <th className="py-2">Status</th>
                          <th className="py-2">Last Test</th>
                          <th className="py-2">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedConnectors.map((connector) => {
                          const target = connector.engine === "sqlite"
                            ? connector.path ?? "(missing path)"
                            : `${connector.host ?? "?"}:${connector.port ?? "?"}/${connector.databaseName ?? "?"}`;
                          return (
                            <tr key={connector.id} className="border-b border-ink-100 dark:border-slate-800">
                              <td className="py-2">{connector.name}</td>
                              <td className="py-2 uppercase">{connector.engine}</td>
                              <td className="py-2 text-xs text-ink-600 dark:text-slate-300">{target}</td>
                              <td className="py-2">
                                <span
                                  className={[
                                    "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                                    statusClass[connector.status],
                                  ].join(" ")}
                                >
                                  {connector.status}
                                </span>
                              </td>
                              <td className="py-2 text-xs">
                                {connector.lastTestedAt ? new Date(connector.lastTestedAt).toLocaleString() : "never"}
                              </td>
                              <td className="py-2">
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    className={secondaryButtonClass}
                                    onClick={() => {
                                      setSelectedConnectorId(connector.id);
                                      void testConnector(connector.id);
                                    }}
                                    disabled={canTestConnector?.can === false}
                                    data-testid={`dbex-connector-test-${connector.id}`}
                                  >
                                    Test
                                  </button>
                                  <button
                                    type="button"
                                    className={secondaryButtonClass}
                                    onClick={() => {
                                      setSelectedConnectorId(connector.id);
                                      tableExplorerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                                    }}
                                    disabled={canReadExplorer?.can === false}
                                    data-testid={`dbex-connector-explore-${connector.id}`}
                                  >
                                    Explore
                                </button>
                                  <button
                                    type="button"
                                    className={secondaryButtonClass}
                                    onClick={() => setPendingDeleteConnector(connector)}
                                    disabled={canDeleteConnector?.can === false}
                                    data-testid={`dbex-connector-delete-${connector.id}`}
                                  >
                                    Delete
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </SurfaceCard>

              <div ref={tableExplorerRef}>
                <SurfaceCard className="p-5">
                  <h3 className="text-base font-semibold text-ink-900 dark:text-white">Table Explorer</h3>
                {canReadExplorer?.can === false ? (
                  <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                    Missing permission: db.explorer:read
                  </p>
                ) : null}
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-4">
                  <select
                    value={selectedConnectorId}
                    onChange={(event) => setSelectedConnectorId(event.target.value)}
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    data-testid="dbex-select-connector"
                  >
                    <option value="">Select connector</option>
                    {connectors.map((connector) => (
                      <option key={connector.id} value={connector.id}>{connector.name}</option>
                    ))}
                  </select>
                  <select
                    value={selectedSchema}
                    onChange={(event) => setSelectedSchema(event.target.value)}
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    disabled={!selectedConnectorId || schemas.length === 0 || canReadExplorer?.can === false}
                    data-testid="dbex-select-schema"
                  >
                    <option value="">Select schema</option>
                    {schemas.map((schema) => (
                      <option key={schema} value={schema}>{schema}</option>
                    ))}
                  </select>
                  <select
                    value={selectedTable}
                    onChange={(event) => setSelectedTable(event.target.value)}
                    className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    disabled={!selectedSchema || tables.length === 0 || canReadExplorer?.can === false}
                    data-testid="dbex-select-table"
                  >
                    <option value="">Select table</option>
                    {tables.map((table) => (
                      <option key={table} value={table}>{table}</option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <select
                      value={rowsSortBy}
                      onChange={(event) => setRowsSortBy(event.target.value)}
                      className="w-full rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      disabled={columns.length === 0}
                      data-testid="dbex-select-sort"
                    >
                      <option value="">Sort column</option>
                      {columns.map((column) => (
                        <option key={column.name} value={column.name}>{column.name}</option>
                      ))}
                    </select>
                    <select
                      value={rowsSortDir}
                      onChange={(event) => setRowsSortDir(event.target.value as "asc" | "desc")}
                      className="rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                      data-testid="dbex-select-sort-dir"
                    >
                      <option value="asc">ASC</option>
                      <option value="desc">DESC</option>
                    </select>
                  </div>
                </div>

                <p className="mt-3 text-xs text-ink-500 dark:text-slate-400">
                  Identifier-safe table access with schema validation, protected system table guardrails, and audited row mutations.
                </p>
                {selectedConnectorId && selectedSchema && tables.length === 0 && !explorerLoading ? (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/40 dark:bg-amber-900/20 dark:text-amber-200">
                    No tables found for schema <span className="font-semibold">{selectedSchema}</span>.
                    {selectedConnector?.engine === "sqlite" ? (
                      <span className="block">
                        Check the SQLite path and ensure the file has tables.
                      </span>
                    ) : null}
                    {selectedConnector?.engine === "mysql" || selectedConnector?.engine === "postgres" ? (
                      <span className="block">
                        Verify the database/schema has tables and the user has `SELECT` access.
                      </span>
                    ) : null}
                  </div>
                ) : null}

                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
                  <div className="rounded-lg border border-surface-200 p-3 dark:border-slate-700">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-500 dark:text-slate-400">
                        Schemas & Tables
                      </p>
                    </div>
                    <input
                      value={tableSearch}
                      onChange={(event) => setTableSearch(event.target.value)}
                      placeholder="Search tables"
                      className="mt-2 w-full rounded-md border border-ink-200 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                      data-testid="dbex-input-table-search"
                    />
                    <div className="mt-3 space-y-3">
                      {schemas.length === 0 ? (
                        <p className="text-xs text-ink-500 dark:text-slate-400">No schemas loaded.</p>
                      ) : (
                        schemas.map((schema) => (
                          <div key={schema}>
                            <button
                              type="button"
                              onClick={() => setSelectedSchema(schema)}
                              className={[
                                "w-full rounded-md px-2 py-1 text-left text-sm",
                                schema === selectedSchema
                                  ? "bg-brand-50 text-brand-700"
                                  : "text-ink-700 hover:bg-surface-50 dark:text-slate-200 dark:hover:bg-slate-800",
                              ].join(" ")}
                              data-testid={`dbex-schema-${schema}`}
                            >
                              {schema}
                            </button>
                            {schema === selectedSchema ? (
                              <div className="mt-2 space-y-1 pl-2">
                                {filteredTables.length === 0 ? (
                                  <p className="text-xs text-ink-500 dark:text-slate-400">No tables found.</p>
                                ) : (
                                  filteredTables.map((table) => (
                                    <button
                                      key={table}
                                      type="button"
                                      onClick={() => setSelectedTable(table)}
                                      className={[
                                        "w-full rounded-md px-2 py-1 text-left text-xs",
                                        table === selectedTable
                                          ? "bg-emerald-50 text-emerald-700"
                                          : "text-ink-600 hover:bg-surface-50 dark:text-slate-300 dark:hover:bg-slate-800",
                                      ].join(" ")}
                                      data-testid={`dbex-table-${table}`}
                                    >
                                      {table}
                                    </button>
                                  ))
                                )}
                              </div>
                            ) : null}
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <input
                        value={rowsFilter}
                        onChange={(event) => setRowsFilter(event.target.value)}
                        placeholder="Filter rows (server-side)"
                        className="min-w-[220px] flex-1 rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                        data-testid="dbex-input-rows-filter"
                      />
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => void reloadRows()}
                          className={secondaryButtonClass}
                          disabled={explorerLoading || !selectedTable}
                          data-testid="dbex-action-rows-refresh"
                        >
                          Refresh Rows
                        </button>
                        <button
                          type="button"
                          onClick={() => openCreateRow()}
                          className={secondaryButtonClass}
                          disabled={mutationBusy || !selectedTable || columns.length === 0 || canCreateRow?.can === false}
                          data-testid="dbex-action-row-create"
                        >
                          Create Row
                        </button>
                      </div>
                    </div>
                    {canCreateRow?.can === false ? (
                      <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                        Missing permission: db.explorer:create
                      </p>
                    ) : null}
                    <p className="mt-2 text-[11px] text-ink-400 dark:text-slate-500">
                      Update/Delete require a table primary key. Protected system tables are blocked.
                    </p>

                    <TablePagination
                      className="mt-3 mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
                      totalItems={rowsTotal}
                      page={rowsPage}
                      pageSize={rowsPageSize}
                      onPageChange={setRowsPage}
                    />

                    {explorerLoading ? (
                      <div className="space-y-2">
                        <div className="h-4 w-1/3 animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                        <div className="h-24 w-full animate-pulse rounded bg-surface-200 dark:bg-slate-700" />
                      </div>
                    ) : rows.length === 0 ? (
                      <p className="text-sm text-ink-600 dark:text-slate-300">No rows found for current selection.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[900px] border-collapse text-left text-sm" data-testid="dbex-table-rows">
                          <thead>
                            <tr className="border-b border-ink-200 dark:border-slate-700">
                              {columns.map((column) => (
                                <th key={column.name} className="py-2 pr-3">
                                  <div className="flex flex-col">
                                    <span>{column.name}</span>
                                    <span className="text-[10px] font-normal text-ink-400 dark:text-slate-500">
                                      {column.type}{column.isPrimaryKey ? " • PK" : ""}
                                    </span>
                                  </div>
                                </th>
                              ))}
                              <th className="py-2 pr-3">Actions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((row, rowIndex) => (
                              <tr key={`row-${rowIndex}`} className="border-b border-ink-100 dark:border-slate-800">
                                {columns.map((column) => (
                                  <td key={`${rowIndex}-${column.name}`} className="py-2 pr-3 text-xs text-ink-700 dark:text-slate-300">
                                    {formatValue(row[column.name])}
                                  </td>
                                ))}
                                <td className="py-2 pr-3">
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      className={secondaryButtonClass}
                                      onClick={() => openEditRow(row)}
                                      disabled={mutationBusy || !primaryKeyColumn || canUpdateRow?.can === false}
                                      data-testid={`dbex-row-edit-${rowIndex}`}
                                    >
                                      Edit
                                    </button>
                                    <button
                                      type="button"
                                      className={secondaryButtonClass}
                                      onClick={() => void deleteRow(row)}
                                      disabled={mutationBusy || !primaryKeyColumn || canDeleteRow?.can === false}
                                      data-testid={`dbex-row-delete-${rowIndex}`}
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                    {(canUpdateRow?.can === false || canDeleteRow?.can === false) ? (
                      <p className="mt-2 text-xs text-amber-600 dark:text-amber-300">
                        Restricted actions: missing db.explorer:update and/or db.explorer:delete permissions.
                      </p>
                    ) : null}
                  </div>
                </div>
                </SurfaceCard>
              </div>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Recent Connection Tests</h3>
                <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">
                  {selectedConnectorId ? `Connector: ${selectedConnectorId}` : "Select a connector to inspect test history."}
                </p>
                <div className="mt-3 space-y-2">
                  {tests.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No test runs yet.</p>
                  ) : (
                    tests.map((item) => (
                      <div key={item.id} className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700">
                        <p className={item.success ? "text-emerald-600" : "text-rose-500"}>
                          {item.success ? "Success" : "Failure"} • {item.latencyMs} ms
                        </p>
                        <p className="text-xs text-ink-600 dark:text-slate-300">{item.message}</p>
                        <p className="text-[11px] text-ink-400 dark:text-slate-500">
                          {new Date(item.createdAt).toLocaleString()} {item.testedByEmail ? `• ${item.testedByEmail}` : ""}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>

              <SurfaceCard className="p-5">
                <h3 className="text-base font-semibold text-ink-900 dark:text-white">Recent Row Audit Events</h3>
                <p className="mt-1 text-xs text-ink-500 dark:text-slate-400">
                  {selectedConnectorId
                    ? `Connector: ${selectedConnectorId}`
                    : "Select a connector to inspect row-level audit events."}
                </p>
                <div className="mt-3 space-y-2">
                  {auditEvents.length === 0 ? (
                    <p className="text-sm text-ink-600 dark:text-slate-300">No row audit events yet.</p>
                  ) : (
                    auditEvents.map((event) => (
                      <div
                        key={event.id}
                        className="rounded-lg border border-surface-200 px-3 py-2 text-sm dark:border-slate-700"
                      >
                        <p className={event.status === "success" ? "text-emerald-600" : "text-rose-500"}>
                          {event.action} • {event.status}
                        </p>
                        <p className="text-xs text-ink-600 dark:text-slate-300">
                          {new Date(event.timestamp).toLocaleString()} {event.actorEmail ? `• ${event.actorEmail}` : ""}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </SurfaceCard>
            </>
          ) : null}
        </div>
      </div>
    </div>
    {rowModalOpen ? (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" data-testid="dbex-row-modal">
        <div className="w-full max-w-3xl rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-base font-semibold text-ink-900 dark:text-white">
              {rowModalMode === "create" ? "Create Row" : "Edit Row"}
            </h4>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => setRowModalOpen(false)}
              disabled={mutationBusy}
              data-testid="dbex-row-modal-close"
            >
              Close
            </button>
          </div>
          <p className="mt-2 text-xs text-ink-500 dark:text-slate-400">
            {rowModalMode === "create"
              ? "Provide values for each column. Empty fields become NULL."
              : `Editing ${primaryKeyColumn}=${editingRowPk}`}
          </p>
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {columns.map((column) => {
              const disabled = rowModalMode === "edit" && column.name === primaryKeyColumn;
              return (
                <label key={column.name} className="text-xs text-ink-600 dark:text-slate-300">
                  <span className="mb-1 block">
                    {column.name} <span className="text-[10px] text-ink-400 dark:text-slate-500">({column.type}{column.isPrimaryKey ? " • PK" : ""})</span>
                  </span>
                  <input
                    value={rowFormValues[column.name] ?? ""}
                    onChange={(event) =>
                      setRowFormValues((prev) => ({ ...prev, [column.name]: event.target.value }))
                    }
                    className="w-full rounded-md border border-ink-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
                    disabled={disabled}
                    data-testid={`dbex-row-input-${column.name}`}
                  />
                </label>
              );
            })}
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => setRowModalOpen(false)}
              disabled={mutationBusy}
              data-testid="dbex-row-modal-cancel"
            >
              Cancel
            </button>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => void submitRow()}
              disabled={mutationBusy}
              data-testid="dbex-row-modal-submit"
            >
              {mutationBusy ? "Working..." : rowModalMode === "create" ? "Create" : "Update"}
            </button>
          </div>
        </div>
      </div>
    ) : null}
    {pendingDeleteRow ? (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" data-testid="dbex-row-delete-modal">
        <div className="w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <h4 className="text-base font-semibold text-ink-900 dark:text-white">Delete Row</h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Delete row {primaryKeyColumn}={String(pendingDeleteRow[primaryKeyColumn] ?? "")} from {selectedTable}?
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setPendingDeleteRow(null)} data-testid="dbex-row-delete-cancel">
              Cancel
            </button>
            <button type="button" className={secondaryButtonClass} onClick={() => void confirmDeleteRow()} data-testid="dbex-row-delete-confirm">
              Confirm Delete
            </button>
          </div>
        </div>
      </div>
    ) : null}
    {pendingDeleteConnector ? (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4" data-testid="dbex-connector-delete-modal">
        <div className="w-full max-w-md rounded-xl border border-surface-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          <h4 className="text-base font-semibold text-ink-900 dark:text-white">Delete Connector</h4>
          <p className="mt-2 text-sm text-ink-600 dark:text-slate-300">
            Delete connector <span className="font-semibold">{pendingDeleteConnector.name}</span> and its metadata?
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" className={secondaryButtonClass} onClick={() => setPendingDeleteConnector(null)} data-testid="dbex-connector-delete-cancel">
              Cancel
            </button>
            <button
              type="button"
              className={secondaryButtonClass}
              onClick={() => {
                void deleteConnector(pendingDeleteConnector.id);
                setPendingDeleteConnector(null);
              }}
              data-testid="dbex-connector-delete-confirm"
            >
              Confirm Delete
            </button>
          </div>
        </div>
      </div>
    ) : null}
    {toastMessage ? (
      <div
        className={[
          "fixed bottom-4 right-4 z-50 rounded-lg border px-4 py-2 text-sm font-medium shadow-md",
          toastTone === "success"
            ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/40 dark:bg-emerald-900/20 dark:text-emerald-300"
            : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300",
        ].join(" ")}
        data-testid="dbex-toast"
      >
        {toastMessage}
      </div>
    ) : null}
    </>
  );
};
