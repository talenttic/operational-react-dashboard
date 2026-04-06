import { type FormEvent, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { apiFetch } from "../auth/apiFetch";
import { API_URL } from "../config/runtime";
import { ThemeToggle } from "../theme/ThemeToggle";

const inputClass =
  "w-full rounded-xl border-surface-200 bg-white py-2 px-3 text-ink-900 placeholder:text-ink-400 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
const buttonClass =
  "w-full rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50";

export const PasswordResetPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const token = useMemo(() => new URLSearchParams(location.search).get("token") ?? "", [location.search]);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError("");
    setMessage("");
    if (!token) {
      setError("Password reset link is missing or invalid.");
      return;
    }
    if (!password.trim()) {
      setError("Enter a new password.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    const response = await apiFetch(`${API_URL}/auth/password-reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      setError(payload.error ?? "Unable to reset password.");
      setSubmitting(false);
      return;
    }

    setMessage("Password updated. You can sign in with your new password.");
    setSubmitting(false);
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="absolute right-4 top-4 z-10">
        <ThemeToggle />
      </div>

      <div className="relative mx-auto flex min-h-screen w-full max-w-3xl items-center px-6 py-10">
        <section className="inf-card w-full p-6 text-center md:p-8">
          <h1 className="font-display text-3xl font-semibold text-ink-900 dark:text-white">Reset password</h1>
          <p className="mt-2 text-base text-ink-500 dark:text-slate-300">
            Choose a new password for your account.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <input
              type="password"
              className={inputClass}
              placeholder="New password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              data-testid="reset-password"
            />
            <input
              type="password"
              className={inputClass}
              placeholder="Confirm password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              data-testid="reset-confirm"
            />

            {error ? (
              <div
                className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/30 dark:text-rose-200"
                data-testid="reset-error"
              >
                {error}
              </div>
            ) : null}
            {message ? (
              <div
                className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-emerald-200"
                data-testid="reset-success"
              >
                {message}
              </div>
            ) : null}

            <button type="submit" className={buttonClass} disabled={submitting} data-testid="reset-submit">
              Reset password
            </button>
          </form>

          <button
            type="button"
            className="mt-4 text-sm font-semibold text-brand-600 hover:text-brand-700"
            onClick={() => navigate("/login")}
            data-testid="reset-back-login"
          >
            Back to login
          </button>
        </section>
      </div>
    </div>
  );
};
