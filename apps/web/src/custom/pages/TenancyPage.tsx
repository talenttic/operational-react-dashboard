import { useCan } from "@refinedev/core";
import { useEffect, useMemo, useState } from "react";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";
import { TablePagination } from "../../components/TablePagination";

type TenantStatus = "active" | "inactive";

type Tenant = {
  id: string;
  name: string;
  slug: string;
  status: TenantStatus;
  createdAt: string;
  updatedAt: string;
};

type TenantEnvironment = {
  id: string;
  tenantId: string;
  tenantName: string;
  name: string;
  environmentType: "dev" | "staging" | "production";
  region: string;
  isDefault: boolean;
};

export const TenancyPage = () => {
  const { data: canList } = useCan({ resource: "tenancy", action: "list" });
  const { data: canUpdate } = useCan({ resource: "tenancy", action: "update" });
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [environments, setEnvironments] = useState<TenantEnvironment[]>([]);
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
    const json = (await response.json()) as { data?: Tenant[] };
    setTenants(json.data ?? []);
  };

  const loadEnvironments = async (tenantId?: string) => {
    const query = tenantId ? `?tenantId=${encodeURIComponent(tenantId)}` : "";
    const response = await apiFetch(`${API_URL}/plugin/tenancy/environments${query}`);
    if (!response.ok) {
      throw new Error(`Failed to load environments (${response.status})`);
    }
    const json = (await response.json()) as { data?: TenantEnvironment[] };
    setEnvironments(json.data ?? []);
  };

  const refresh = async (tenantId?: string) => {
    setLoading(true);
    setError("");
    try {
      await Promise.all([loadTenants(), loadEnvironments(tenantId)]);
    } catch (refreshError) {
      setError(refreshError instanceof Error ? refreshError.message : "Failed to load tenancy data");
    } finally {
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
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to create tenant (${response.status})`);
    }

    setNewTenantName("");
    setNewTenantSlug("");
    await refresh();
  };

  const toggleTenantStatus = async (tenant: Tenant) => {
    const nextStatus: TenantStatus = tenant.status === "active" ? "inactive" : "active";
    const response = await apiFetch(`${API_URL}/plugin/tenancy/tenants/${encodeURIComponent(tenant.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      throw new Error(json.error ?? `Failed to update tenant (${response.status})`);
    }
    await refresh(selectedTenantId || undefined);
  };

  if (canList?.can === false) {
    return (
      <SurfaceCard className="p-6">
        <p className="text-sm text-ink-600 dark:text-slate-300">
          You do not have permission to access tenant management.
        </p>
      </SurfaceCard>
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Tenant / Environment Management"
        subtitle="Manage tenant inventory and inspect scoped environments for profile-aware operations."
      />

      {error ? (
        <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/20 dark:text-rose-200">
          {error}
        </SurfaceCard>
      ) : null}

      <SurfaceCard className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-ink-600 dark:text-slate-300">
            Route: <code>/plugins/tenancy</code>
          </p>
          <button
            type="button"
            onClick={() => void refresh(selectedTenantId || undefined)}
            disabled={loading}
            className="rounded-md border border-surface-200 px-3 py-1.5 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-4">
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Tenant Inventory</h3>
        <div className="mt-3 overflow-x-auto">
          <TablePagination
            className="mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
            totalItems={tenants.length}
            page={safeTenantsPage}
            pageSize={tenantsPageSize}
            onPageChange={setTenantsPage}
          />
          <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
            <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Slug</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Updated</th>
                <th className="px-3 py-2">Actions</th>
              </tr>
            </thead>
            <tbody>
              {pagedTenants.map((tenant) => (
                <tr key={tenant.id} className="border-t border-surface-200 dark:border-slate-800">
                  <td className="px-3 py-3 font-semibold">{tenant.name}</td>
                  <td className="px-3 py-3">{tenant.slug}</td>
                  <td className="px-3 py-3">{tenant.status}</td>
                  <td className="px-3 py-3">{new Date(tenant.updatedAt).toLocaleString()}</td>
                  <td className="px-3 py-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedTenantId(tenant.id);
                          void loadEnvironments(tenant.id).catch((loadError) => {
                            setError(
                              loadError instanceof Error ? loadError.message : "Failed to load environments",
                            );
                          });
                        }}
                        className="rounded-md border border-surface-200 px-2 py-1 text-xs font-semibold text-ink-700 dark:border-slate-700 dark:text-slate-200"
                      >
                        Select
                      </button>
                      <button
                        type="button"
                        disabled={!canUpdate?.can}
                        onClick={() =>
                          void toggleTenantStatus(tenant).catch((updateError) => {
                            setError(
                              updateError instanceof Error ? updateError.message : "Failed to update tenant",
                            );
                          })
                        }
                        className="rounded-md border border-surface-200 px-2 py-1 text-xs font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
                      >
                        {tenant.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-4">
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Create Tenant</h3>
        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          <input
            value={newTenantName}
            onChange={(event) => setNewTenantName(event.target.value)}
            placeholder="Tenant name"
            className="rounded-md border border-surface-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <input
            value={newTenantSlug}
            onChange={(event) => setNewTenantSlug(event.target.value)}
            placeholder="tenant-slug"
            className="rounded-md border border-surface-200 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            disabled={!canUpdate?.can}
            onClick={() =>
              void createTenant().catch((createError) => {
                setError(createError instanceof Error ? createError.message : "Failed to create tenant");
              })
            }
            className="rounded-md border border-surface-200 px-3 py-1.5 text-sm font-semibold text-ink-700 disabled:opacity-60 dark:border-slate-700 dark:text-slate-200"
          >
            Create
          </button>
        </div>
      </SurfaceCard>

      <SurfaceCard className="p-4">
        <h3 className="text-base font-semibold text-ink-900 dark:text-white">Environment Scope</h3>
        <p className="mt-1 text-sm text-ink-600 dark:text-slate-300">
          Showing {filteredEnvironments.length} environments{selectedTenantId ? ` for ${selectedTenantId}` : ""}.
        </p>
        <div className="mt-3 overflow-x-auto">
          <TablePagination
            className="mb-3 flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
            totalItems={filteredEnvironments.length}
            page={safeEnvPage}
            pageSize={envPageSize}
            onPageChange={setEnvPage}
          />
          <table className="min-w-full text-left text-sm text-ink-800 dark:text-slate-200">
            <thead className="text-xs uppercase tracking-wide text-ink-500 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2">Tenant</th>
                <th className="px-3 py-2">Environment</th>
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Region</th>
                <th className="px-3 py-2">Default</th>
              </tr>
            </thead>
            <tbody>
              {pagedEnvironments.map((environment) => (
                <tr key={environment.id} className="border-t border-surface-200 dark:border-slate-800">
                  <td className="px-3 py-3">{environment.tenantName}</td>
                  <td className="px-3 py-3 font-semibold">{environment.name}</td>
                  <td className="px-3 py-3">{environment.environmentType}</td>
                  <td className="px-3 py-3">{environment.region}</td>
                  <td className="px-3 py-3">{environment.isDefault ? "yes" : "no"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SurfaceCard>
    </div>
  );
};
