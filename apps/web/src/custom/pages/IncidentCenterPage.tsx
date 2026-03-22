import { useEffect, useState } from "react";
import { API_URL } from "../../config/runtime";
import { apiFetch } from "../../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

interface IncidentCenterHealthResponse {
  module: string;
  ok: boolean;
  timestamp: string;
}

export const IncidentCenterPage = () => {
  const [health, setHealth] = useState<IncidentCenterHealthResponse | null>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    void apiFetch(`${API_URL}/plugin/incident-center/health`)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(`Failed to load module health (${response.status})`);
        }
        const json = (await response.json()) as IncidentCenterHealthResponse;
        setHealth(json);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to load module health");
      });
  }, []);

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Incident Center"
        subtitle="Custom module scaffold generated in apps/web/src/custom and apps/api/src/custom."
      />

      <SurfaceCard className="p-6">
        <p className="text-sm text-ink-600 dark:text-slate-300">
          Module endpoint: <code>/plugin/incident-center/health</code>
        </p>
        {error ? <p className="mt-3 text-sm font-medium text-red-600">{error}</p> : null}
        {health ? (
          <div className="mt-3 text-sm text-ink-700 dark:text-slate-200">
            <p>Module: {health.module}</p>
            <p>Status: {health.ok ? "ok" : "down"}</p>
            <p>Timestamp: {health.timestamp}</p>
          </div>
        ) : null}
      </SurfaceCard>
    </div>
  );
};
