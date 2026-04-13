import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useLogin } from "@refinedev/core";
import type { AppUser, RuntimePublicConfig } from "@shared";
import { useNavigate } from "react-router-dom";
import { API_URL, fetchPublicRuntimeConfig } from "../config/runtime";
import { apiFetch } from "../auth/apiFetch";
import { setSession } from "../auth/session";
import { ThemeToggle } from "../theme/ThemeToggle";
import { buildThemeStyle, defaultBranding } from "../theme/themeBranding";

const EyeIcon = ({ open }: { open: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
    {open ? (
      <path d="M12 4.5C7 4.5 2.73 7.61 1 12c1.73 4.39 6 7.5 11 7.5s9.27-3.11 11-7.5c-1.73-4.39-6-7.5-11-7.5zM12 17c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5zm0-8c-1.66 0-3 1.34-3 3s1.34 3 3 3 3-1.34 3-3-1.34-3-3-3z" />
    ) : (
      <path d="M12 7c2.76 0 5 2.24 5 5 0 .65-.13 1.26-.36 1.83l2.92 2.92c1.51-1.26 2.7-2.89 3.43-4.75-1.73-4.39-6-7.5-11-7.5-1.4 0-2.74.25-3.98.7l2.16 2.16C10.74 7.13 11.35 7 12 7zM2 4.27l2.28 2.28.46.46C3.08 8.3 1.78 10.02 1 12c1.73 4.39 6 7.5 11 7.5 1.55 0 3.03-.3 4.38-.84l.42.42L19.73 22 21 20.73 3.27 3 2 4.27zM7.53 9.8l1.55 1.55c-.05.21-.08.43-.08.65 0 1.66 1.34 3 3 3 .22 0 .44-.03.65-.08l1.55 1.55c-.67.33-1.41.53-2.2.53-2.76 0-5-2.24-5-5 0-.79.2-1.53.53-2.2zm4.31-.78l3.15 3.15.02-.16c0-1.66-1.34-3-3-3l-.17.01z" />
    )}
  </svg>
);

const LockIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
  </svg>
);

const EmailIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
    <path d="M20 4H4c-1.1 0-1.99.9-1.99 2L2 18c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z" />
  </svg>
);

const SsoIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" className="h-5 w-5 fill-current">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54c-.26-.81-1-1.39-1.9-1.39h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 2.08-.8 3.97-2.1 5.39z" />
  </svg>
);

export const LoginPage = () => {
  const { mutate: login, isLoading } = useLogin();
  const navigate = useNavigate();
  const [config, setConfig] = useState<RuntimePublicConfig | null>(null);
  const [error, setError] = useState<string>("");
  const [email, setEmail] = useState("admin@enterprise.local");
  const [password, setPassword] = useState("admin123!");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const branding = config?.branding ?? defaultBranding;
  const themeStyle = useMemo(() => buildThemeStyle(branding), [branding]);

  useEffect(() => {
    void fetchPublicRuntimeConfig()
      .then(setConfig)
      .catch((err: Error) => {
        setError(err.message);
      });
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    for (const [key, value] of Object.entries(themeStyle)) {
      root.style.setProperty(key, String(value));
    }
    return () => {
      for (const key of Object.keys(themeStyle)) {
        root.style.removeProperty(key);
      }
    };
  }, [themeStyle]);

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
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-400">
                    <EmailIcon />
                  </span>
                  <input
                    id="email"
                    data-testid="login-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="w-full rounded-xl border-surface-200 bg-white py-2 pl-10 pr-3 text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    placeholder="Enter your email"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="password"
                  className="mb-1 block text-sm font-medium text-slate-700 dark:text-slate-200"
                >
                  Password
                </label>
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-ink-400">
                    <LockIcon />
                  </span>
                  <input
                    id="password"
                    data-testid="login-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="w-full rounded-xl border-surface-200 bg-white py-2 pl-10 pr-10 text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    placeholder="Enter your password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 flex items-center pr-3 text-ink-400 hover:text-ink-600 dark:hover:text-slate-300"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    <EyeIcon open={showPassword} />
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(event) => setRememberMe(event.target.checked)}
                    className="h-4 w-4 rounded border-surface-300 text-brand-500 focus:ring-brand-500"
                  />
                  Remember me
                </label>
                <button
                  type="button"
                  className="text-sm font-medium text-brand-600 hover:text-brand-500 dark:text-brand-400"
                >
                  Forgot password?
                </button>
              </div>
              <button
                type="submit"
                data-testid="login-submit"
                disabled={isLoading}
                className="inline-flex w-full items-center justify-center rounded-2xl border border-brand-500 bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-float transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? (
                  <>
                    <svg className="mr-2 h-4 w-4 animate-spin" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Signing in...
                  </>
                ) : (
                  "Sign in with Direct Login"
                )}
              </button>
            </form>
          ) : null}

          <div className="mt-4 space-y-3">
            {config?.authProviders.oidc.enabled ? (
              <button
                type="button"
                onClick={() => void startSso("oidc")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-surface-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 transition hover:border-brand-200 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-100"
              >
                <SsoIcon />
                Continue with OIDC
              </button>
            ) : null}
            {config?.authProviders.saml.enabled ? (
              <button
                type="button"
                onClick={() => void startSso("saml")}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-surface-200 bg-white px-4 py-2.5 text-sm font-semibold text-ink-800 transition hover:border-brand-200 dark:border-slate-700 dark:bg-slate-950/40 dark:text-slate-100"
              >
                <SsoIcon />
                Continue with SAML
              </button>
            ) : null}
          </div>

          {error ? (
            <p
              className="mt-4 rounded-lg border border-rose-300/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100"
              data-testid="login-error"
            >
              {error}
            </p>
          ) : null}
        </section>
      </div>
    </div>
  );
};
