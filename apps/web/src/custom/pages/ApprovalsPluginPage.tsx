import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

interface ApprovalsPluginStatus {
  plugin: string;
  ok: boolean;
  timestamp: string;
}

export const ApprovalsPluginPage = () => {
  const [status, setStatus] = useState<ApprovalsPluginStatus | null>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    void apiFetch(`${API_URL}/plugin/approvals/status`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load plugin status (${response.status})`);
        }
        setStatus((await response.json()) as ApprovalsPluginStatus);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Unable to load plugin status");
      });
  }, []);

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Approvals Plugin"
        subtitle="Generated plugin page stub. Replace this with your feature UI."
      />

      <SurfaceCard className="p-6">
        <p className="text-sm text-ink-600 dark:text-slate-300">
          Health endpoint: <code>/plugin/approvals/status</code>
        </p>
        {error ? <p className="mt-3 text-sm font-medium text-red-600">{error}</p> : null}
        {status ? (
          <div className="mt-3 text-sm text-ink-700 dark:text-slate-200">
            <p>Plugin: {status.plugin}</p>
            <p>Status: {status.ok ? "ok" : "down"}</p>
            <p>Timestamp: {status.timestamp}</p>
          </div>
        ) : null}
      </SurfaceCard>
    </div>
  );
};
