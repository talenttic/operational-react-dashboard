import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";

type ConnectorProvider = "trello" | "rag" | "indesign" | "canto";
type ConnectorStatus = "connected" | "degraded" | "disconnected";

type IntegrationConnector = {
  id: string;
  name: string;
  provider: ConnectorProvider;
  status: ConnectorStatus;
  baseUrl: string | null;
  configJson: string;
  lastTestedAt: string | null;
  testError: string | null;
  createdAt: string;
  updatedAt: string;
};

type IntegrationSyncRun = {
  id: string;
  connectorId: string;
  connectorProvider: ConnectorProvider;
  status: "queued" | "running" | "success" | "failed";
  detail: string | null;
  startedAt: string;
  finishedAt: string | null;
  createdAt: string;
};

export const IntegrationHubPage = () => {
  const [connectors, setConnectors] = useState<IntegrationConnector[]>([]);
  const [syncRuns, setSyncRuns] = useState<IntegrationSyncRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [newName, setNewName] = useState("New Connector");
  const [newProvider, setNewProvider] = useState<ConnectorProvider>("trello");
  const [newBaseUrl, setNewBaseUrl] = useState("");
  const [connectorsPage, setConnectorsPage] = useState(1);
  const [syncRunsPage, setSyncRunsPage] = useState(1);
  const connectorsPageSize = 10;
  const syncRunsPageSize = 10;

  const secondaryButtonClass =
    "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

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

      const connectorsJson = (await connectorsResponse.json()) as { data?: IntegrationConnector[] };
      const syncRunsJson = (await syncRunsResponse.json()) as { data?: IntegrationSyncRun[] };

      setConnectors(connectorsJson.data ?? []);
      setSyncRuns(syncRunsJson.data ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load integration hub data");
    } finally {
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

  const updateConnector = async (connector: IntegrationConnector) => {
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

  const testConnector = async (connectorId: string) => {
    const response = await apiFetch(
      `${API_URL}/plugin/integrations/connectors/${encodeURIComponent(connectorId)}/test`,
      {
        method: "POST",
      },
    );
    if (!response.ok) {
      throw new Error(`Failed to test connector (${response.status})`);
    }
    await loadData();
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Integration Hub"
        subtitle="Connector inventory, status tracking, and connection diagnostics for Trello, AI/RAG, InDesign, and Canto."
      />

      {error ? (
        <SurfaceCard>
          <p className="text-sm text-rose-500">{error}</p>
        </SurfaceCard>
      ) : null}

      <SurfaceCard>
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-ink-600 dark:text-slate-300">
            Manage connector definitions and run connectivity checks before pipeline execution.
          </p>
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className={secondaryButtonClass}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </SurfaceCard>

      <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Create Connector</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="Connector name"
            className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <select
            value={newProvider}
            onChange={(event) => setNewProvider(event.target.value as ConnectorProvider)}
            className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="trello">trello</option>
            <option value="rag">rag</option>
            <option value="indesign">indesign</option>
            <option value="canto">canto</option>
          </select>
          <input
            value={newBaseUrl}
            onChange={(event) => setNewBaseUrl(event.target.value)}
            placeholder="https://..."
            className="rounded-md border border-ink-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
        </div>
        <div className="mt-3">
          <button
            type="button"
            onClick={() =>
              void createConnector().catch((createError) => {
                setError(createError instanceof Error ? createError.message : "Failed to create connector");
              })
            }
            className={secondaryButtonClass}
          >
            Create
          </button>
        </div>
      </SurfaceCard>

      <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Connectors</h3>
        <div className="mt-4 overflow-x-auto">
          <TablePagination
            className="mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
            totalItems={connectors.length}
            page={safeConnectorsPage}
            pageSize={connectorsPageSize}
            onPageChange={setConnectorsPage}
          />
          <table className="w-full min-w-[900px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ink-200 dark:border-slate-700">
                <th className="py-2">Name</th>
                <th className="py-2">Provider</th>
                <th className="py-2">Status</th>
                <th className="py-2">Base URL</th>
                <th className="py-2">Last Tested</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedConnectors.map((connector) => (
                <tr key={connector.id} className="border-b border-ink-100 dark:border-slate-800">
                  <td className="py-2">{connector.name}</td>
                  <td className="py-2">{connector.provider}</td>
                  <td className="py-2">{connector.status}</td>
                  <td className="py-2">
                    <input
                      value={connector.baseUrl ?? ""}
                      onChange={(event) => {
                        setConnectors((prev) =>
                          prev.map((item) =>
                            item.id === connector.id ? { ...item, baseUrl: event.target.value } : item,
                          ),
                        );
                      }}
                      className="w-full rounded-md border border-ink-200 px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-900"
                    />
                  </td>
                  <td className="py-2">{connector.lastTestedAt ?? "never"}</td>
                  <td className="py-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void updateConnector(connector).catch((updateError) => {
                            setError(
                              updateError instanceof Error ? updateError.message : "Failed to update connector",
                            );
                          })
                        }
                        className="rounded-md border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-surface-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void testConnector(connector.id).catch((testError) => {
                            setError(testError instanceof Error ? testError.message : "Failed to test connector");
                          })
                        }
                        className="rounded-md border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-surface-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Test
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Recent Sync Runs</h3>
        <div className="mt-4 overflow-x-auto">
          <TablePagination
            className="mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
            totalItems={syncRuns.length}
            page={safeSyncRunsPage}
            pageSize={syncRunsPageSize}
            onPageChange={setSyncRunsPage}
          />
          <table className="w-full min-w-[860px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-ink-200 dark:border-slate-700">
                <th className="py-2">Run ID</th>
                <th className="py-2">Connector</th>
                <th className="py-2">Status</th>
                <th className="py-2">Detail</th>
                <th className="py-2">Created At</th>
              </tr>
            </thead>
            <tbody>
              {pagedSyncRuns.map((run) => (
                <tr key={run.id} className="border-b border-ink-100 dark:border-slate-800">
                  <td className="py-2">{run.id}</td>
                  <td className="py-2">{run.connectorProvider}</td>
                  <td className="py-2">{run.status}</td>
                  <td className="py-2">{run.detail ?? "-"}</td>
                  <td className="py-2">{run.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
};
