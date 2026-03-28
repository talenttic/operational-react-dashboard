import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useLogin } from "@refinedev/core";
import type { AppUser, RuntimePublicConfig } from "@shared";
import { useNavigate } from "react-router-dom";
import { API_URL, fetchPublicRuntimeConfig } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { setSession } from "../auth/session";
import { ThemeToggle } from "../theme/ThemeToggle";

export const LoginPage = () => {
  const { mutate: login, isLoading } = useLogin();
  const navigate = useNavigate();
  const [config, setConfig] = useState<RuntimePublicConfig | null>(null);
  const [error, setError] = useState<string>("");
  const [email, setEmail] = useState("admin@enterprise.local");
  const [password, setPassword] = useState("admin123!");

  useEffect(() => {
    void fetchPublicRuntimeConfig()
      .then(setConfig)
      .catch((err: Error) => {
        setError(err.message);
      });
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ssoUser = params.get("ssoUser");
    const ssoError = params.get("ssoError");

    if (ssoError) {
      setError(ssoError);
      return;
    }

    if (!ssoUser) {
      return;
    }

    try {
      const normalized = ssoUser.replace(/-/g, "+").replace(/_/g, "/");
      const withPadding = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
      const parsedUser = JSON.parse(atob(withPadding)) as AppUser;
      setSession({ user: parsedUser });
      navigate("/", { replace: true });
    } catch {
      setError("Unable to complete SSO login.");
    }
  }, [navigate]);

  const enabledProviders = useMemo(() => {
    if (!config) {
      return [];
    }

    return (["direct", "oidc", "saml"] as const).filter(
      (provider) => config.authProviders[provider].enabled,
    );
  }, [config]);

  const onDirectLogin = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    login(
      {
        provider: "direct",
        email,
        password,
      },
      {
        onError: (err) => setError(err.message),
      },
    );
  };

  const startSso = async (provider: "oidc" | "saml") => {
    setError("");
    const response = await apiFetch(`${API_URL}/auth/sso/start`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider }),
    });

    if (!response.ok) {
      const json = (await response.json().catch(() => ({}))) as { error?: string };
      setError(json.error ?? "Unable to start SSO");
      return;
    }

    const json = (await response.json()) as { redirectUrl: string };
    window.location.href = json.redirectUrl;
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      <div className="relative mx-auto grid min-h-screen w-full max-w-[1680px] grid-cols-1 gap-8 px-6 py-10 lg:grid-cols-[1.1fr_0.9fr] lg:items-center lg:px-12">
        <section className="space-y-6 text-center lg:text-left">
          <p className="inline-flex rounded-full bg-brand-500 px-3 py-1 text-xs font-medium uppercase tracking-[0.2em] text-white">
            Enterprise Dashboard
          </p>
          <h1 className="font-display text-5xl font-bold leading-tight text-ink-900 dark:text-white md:text-6xl">
            Secure access for your operations cockpit.
          </h1>
          <p className="mx-auto max-w-xl text-xl text-ink-500 dark:text-slate-300 lg:mx-0">
            Runtime auth configuration is read from the API. Provider list source:
            <span className="ml-2 rounded-md bg-white px-2 py-1 font-semibold text-ink-900 dark:bg-white/10 dark:text-slate-100">
              {config?.source ?? "loading"}
            </span>
          </p>

          {config ? (
            <ul className="flex flex-wrap justify-center gap-2 lg:justify-start">
              {enabledProviders.map((provider) => (
                <li
                  key={provider}
                  className="rounded-full border border-surface-200 bg-white px-3 py-1 text-sm text-ink-800 shadow-sm dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200"
                >
                  {config.authProviders[provider].label}
                </li>
              ))}
            </ul>
          ) : (
            <p className="animate-pulse text-sm text-slate-500 dark:text-slate-300">
              Loading auth providers...
            </p>
          )}
        </section>

        <section className="inf-card p-6 text-center md:p-8">
          <h2 className="font-display text-4xl font-semibold text-ink-900 dark:text-white">Sign in</h2>
          <p className="mt-2 text-base text-ink-500 dark:text-slate-300">
            Use your enabled provider to continue.
          </p>

          {config?.authProviders.direct.enabled ? (
            <form onSubmit={onDirectLogin} className="mt-6 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  className="w-full rounded-xl border-surface-200 bg-white text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label
                  htmlFor="password"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-xl border-surface-200 bg-white text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center rounded-2xl border border-brand-500 bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? "Signing in..." : "Sign in with Direct Login"}
              </button>
            </form>
          ) : null}

          <div className="mt-4 space-y-3">
            {config?.authProviders.oidc.enabled ? (
              <button
                type="button"
                onClick={() => void startSso("oidc")}
                className="w-full rounded-2xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-200 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-100"
              >
                Continue with OIDC
              </button>
            ) : null}
            {config?.authProviders.saml.enabled ? (
              <button
                type="button"
                onClick={() => void startSso("saml")}
                className="w-full rounded-2xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-200 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-100"
              >
                Continue with SAML
              </button>
            ) : null}
          </div>

          {error ? (
            <p className="mt-4 rounded-lg border border-rose-300/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100">
              {error}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
};
