import { useEffect, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { API_URL } from "../../config/runtime";
import { TablePagination } from "../../components/TablePagination";

type CredentialStatus = "healthy" | "expiring_soon" | "expired" | "stale_rotation";

type CredentialItem = {
  id: string;
  name: string;
  provider: string;
  owner: string;
  expiresAt: string | null;
  lastRotatedAt: string | null;
  rotationIntervalDays: number;
  status: CredentialStatus;
  notes: string | null;
};

type CredentialHealthResponse = {
  summary: {
    total: number;
    healthy: number;
    expiringSoon: number;
    expired: number;
    staleRotation: number;
  };
  items: CredentialItem[];
};

const statusLabel: Record<CredentialStatus, string> = {
  healthy: "Healthy",
  expiring_soon: "Expires Soon",
  expired: "Expired",
  stale_rotation: "Stale Rotation",
};

const statusClass: Record<CredentialStatus, string> = {
  healthy: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
  expiring_soon: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
  expired: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
  stale_rotation: "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300",
};

export const CredentialHealthPage = () => {
  const [data, setData] = useState<CredentialHealthResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [itemsPage, setItemsPage] = useState(1);
  const itemsPageSize = 12;

  const secondaryButtonClass =
    "rounded-lg border border-surface-300 bg-white px-3 py-1.5 text-sm font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800";

  const refresh = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/plugin/credentials/health`);
      if (!response.ok) {
        throw new Error(`Failed to load credential health (${response.status})`);
      }
      const json = (await response.json()) as { data?: CredentialHealthResponse };
      setData(json.data ?? null);
    } catch (refreshError) {
      setError(
        refreshError instanceof Error
          ? refreshError.message
          : "Failed to load credential health data",
      );
    } finally {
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

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Secrets & Credential Health"
        subtitle="Metadata-only credential inventory with expiry and rotation risk visibility."
      />

      {error ? (
        <SurfaceCard>
          <p className="text-sm text-rose-500">{error}</p>
        </SurfaceCard>
      ) : null}

      <SurfaceCard>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-600 dark:text-slate-300">
            This page stores only metadata for governance. Secret values are never persisted.
          </p>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className={secondaryButtonClass}
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
        <p className="mt-3 text-sm text-ink-600 dark:text-slate-300">
          Open this page at <code>/plugins/credentials</code>.
        </p>
      </SurfaceCard>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
        <SurfaceCard>
          <p className="text-sm text-ink-600 dark:text-slate-300">Total</p>
          <p className="mt-1 text-2xl font-semibold text-ink-900 dark:text-white">
            {data?.summary.total ?? 0}
          </p>
        </SurfaceCard>
        <SurfaceCard>
          <p className="text-sm text-ink-600 dark:text-slate-300">Healthy</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-600 dark:text-emerald-300">
            {data?.summary.healthy ?? 0}
          </p>
        </SurfaceCard>
        <SurfaceCard>
          <p className="text-sm text-ink-600 dark:text-slate-300">Expires Soon</p>
          <p className="mt-1 text-2xl font-semibold text-amber-600 dark:text-amber-300">
            {data?.summary.expiringSoon ?? 0}
          </p>
        </SurfaceCard>
        <SurfaceCard>
          <p className="text-sm text-ink-600 dark:text-slate-300">Expired</p>
          <p className="mt-1 text-2xl font-semibold text-rose-600 dark:text-rose-300">
            {data?.summary.expired ?? 0}
          </p>
        </SurfaceCard>
        <SurfaceCard>
          <p className="text-sm text-ink-600 dark:text-slate-300">Stale Rotation</p>
          <p className="mt-1 text-2xl font-semibold text-orange-600 dark:text-orange-300">
            {data?.summary.staleRotation ?? 0}
          </p>
        </SurfaceCard>
      </div>

      <SurfaceCard>
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Inventory</h3>
        {data?.items?.length ? (
          <div className="mt-3 overflow-x-auto">
            <TablePagination
              className="mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
              totalItems={totalItems}
              page={safeItemsPage}
              pageSize={itemsPageSize}
              onPageChange={setItemsPage}
            />
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
                <tr>
                  <th className="px-2 py-2">Name</th>
                  <th className="px-2 py-2">Provider</th>
                  <th className="px-2 py-2">Owner</th>
                  <th className="px-2 py-2">Expires</th>
                  <th className="px-2 py-2">Last Rotated</th>
                  <th className="px-2 py-2">Risk</th>
                </tr>
              </thead>
              <tbody>
                {pagedItems.map((item) => (
                  <tr
                    key={item.id}
                    className="border-t border-ink-100 text-ink-700 dark:border-slate-800 dark:text-slate-200"
                  >
                    <td className="px-2 py-2 font-medium">{item.name}</td>
                    <td className="px-2 py-2">{item.provider}</td>
                    <td className="px-2 py-2">{item.owner}</td>
                    <td className="px-2 py-2">{item.expiresAt ?? "n/a"}</td>
                    <td className="px-2 py-2">{item.lastRotatedAt ?? "n/a"}</td>
                    <td className="px-2 py-2">
                      <span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${statusClass[item.status]}`}>
                        {statusLabel[item.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-3 text-sm text-ink-600 dark:text-slate-300">
            No credential metadata found yet.
          </p>
        )}
      </SurfaceCard>
    </div>
  );
};
