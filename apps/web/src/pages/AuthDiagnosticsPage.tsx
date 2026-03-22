import { useEffect, useState } from "react";
import { API_URL } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { SectionHeader, SurfaceCard } from "../components/Infographic";

interface CheckItem {
  name: string;
  ok: boolean;
  detail: string;
}

interface ProviderDiagnostics {
  enabled: boolean;
  ready: boolean;
  checks: CheckItem[];
}

interface AuthDiagnosticsResponse {
  direct: ProviderDiagnostics;
  oidc: ProviderDiagnostics;
  saml: ProviderDiagnostics;
  runtime: {
    pendingOidcStates: number;
    postLoginRedirects: {
      oidc: string;
      saml: string;
    };
  };
}

export const AuthDiagnosticsPage = () => {
  const [data, setData] = useState<AuthDiagnosticsResponse | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    void apiFetch(`${API_URL}/auth/diagnostics`)
      .then(async (response) => {
        if (!response.ok) {
          const json = (await response.json().catch(() => ({}))) as { error?: string };
          throw new Error(json.error ?? `Diagnostics request failed (${response.status})`);
        }
        return (await response.json()) as AuthDiagnosticsResponse;
      })
      .then((json) => setData(json))
      .catch((err: Error) => setError(err.message));
  }, []);

  const providers: Array<{ key: "direct" | "oidc" | "saml"; title: string }> = [
    { key: "direct", title: "Direct" },
    { key: "oidc", title: "OIDC" },
    { key: "saml", title: "SAML" },
  ];

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Auth Diagnostics"
        subtitle="Validate auth provider configuration and runtime readiness."
      />

      {error ? (
        <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </SurfaceCard>
      ) : null}

      {!data ? (
        <SurfaceCard className="p-4 text-sm text-ink-600 dark:text-slate-300">
          Loading diagnostics...
        </SurfaceCard>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {providers.map((provider) => {
            const item = data[provider.key];
            return (
              <SurfaceCard key={provider.key} className="p-5">
                <h3 className="text-lg font-semibold text-ink-900 dark:text-white">{provider.title}</h3>
                <p className="mt-2 text-sm text-ink-700 dark:text-slate-200">
                  Enabled:{" "}
                  <span className={item.enabled ? "font-semibold text-emerald-600" : "font-semibold text-ink-500"}>
                    {item.enabled ? "yes" : "no"}
                  </span>
                </p>
                <p className="text-sm text-ink-700 dark:text-slate-200">
                  Ready:{" "}
                  <span className={item.ready ? "font-semibold text-emerald-600" : "font-semibold text-amber-600"}>
                    {item.ready ? "yes" : "no"}
                  </span>
                </p>
                <ul className="mt-3 space-y-2 text-sm">
                  {item.checks.map((check) => (
                    <li key={check.name} className="rounded-lg border border-surface-200 p-2 dark:border-slate-800">
                      <p className="font-semibold text-ink-900 dark:text-white">{check.name}</p>
                      <p className="text-ink-600 dark:text-slate-300">{check.detail}</p>
                    </li>
                  ))}
                </ul>
              </SurfaceCard>
            );
          })}
        </div>
      )}

      {data ? (
        <SurfaceCard className="p-5 text-sm text-ink-700 dark:text-slate-200">
          <p>Pending OIDC states: {data.runtime.pendingOidcStates}</p>
          <p className="mt-2 break-all">OIDC post-login redirect: {data.runtime.postLoginRedirects.oidc}</p>
          <p className="mt-2 break-all">SAML post-login redirect: {data.runtime.postLoginRedirects.saml}</p>
        </SurfaceCard>
      ) : null}
    </div>
  );
};
