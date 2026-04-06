import { useEffect, useState } from "react";
import { useCan } from "@refinedev/core";
import { apiFetch } from "../../auth/apiFetch";
import { API_URL } from "../../config/runtime";
import { SectionHeader, SurfaceCard } from "../../components/Infographic";

type EmailSettings = {
  provider: "smtp";
  host: string;
  port: number;
  secure: boolean;
  username: string;
  fromEmail: string;
  fromName: string;
  replyTo: string;
  hasPassword: boolean;
  updatedAt: string;
};

const inputClass =
  "w-full rounded-xl border-surface-200 bg-white text-sm text-ink-900 focus:border-brand-500 focus:ring-brand-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white";
const buttonClass =
  "rounded-2xl border border-surface-200 bg-white px-4 py-2 text-sm font-semibold text-ink-800 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
const primaryButtonClass =
  "rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-float transition hover:bg-brand-600 disabled:cursor-not-allowed disabled:opacity-50";

const readError = async (response: Response): Promise<string> => {
  const fallback = `${response.status} ${response.statusText}`.trim();
  const body = (await response.json().catch(() => ({}))) as { error?: string };
  return body.error ?? fallback;
};

export const EmailProviderPage = () => {
  const [settings, setSettings] = useState<EmailSettings | null>(null);
  const [host, setHost] = useState("");
  const [port, setPort] = useState(587);
  const [secure, setSecure] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fromEmail, setFromEmail] = useState("");
  const [fromName, setFromName] = useState("");
  const [replyTo, setReplyTo] = useState("");
  const [testTo, setTestTo] = useState("");
  const [testSubject, setTestSubject] = useState("Email provider test");
  const [testBody, setTestBody] = useState("This is a test email from the Email Provider plugin.");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const { data: canRead } = useCan({ resource: "email.settings", action: "list" });
  const { data: canUpdate } = useCan({ resource: "email.settings", action: "update" });
  const { data: canSend } = useCan({ resource: "email", action: "send" });

  const loadSettings = async () => {
    setLoading(true);
    setError("");
    const response = await apiFetch(`${API_URL}/plugin/email/settings`);
    if (!response.ok) {
      setError(await readError(response));
      setLoading(false);
      return;
    }
    const payload = (await response.json()) as { data?: EmailSettings };
    const next = payload.data ?? null;
    setSettings(next);
    if (next) {
      setHost(next.host);
      setPort(next.port || 587);
      setSecure(next.secure);
      setUsername(next.username);
      setFromEmail(next.fromEmail);
      setFromName(next.fromName);
      setReplyTo(next.replyTo);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (canRead?.can) {
      void loadSettings();
    } else {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canRead?.can]);

  const saveSettings = async () => {
    setSaving(true);
    setError("");
    setMessage("");
    const payload: Record<string, unknown> = {
      host: host.trim(),
      port: Number(port),
      secure,
      username: username.trim(),
      fromEmail: fromEmail.trim(),
      fromName: fromName.trim(),
      replyTo: replyTo.trim(),
    };
    if (password.trim()) {
      payload.password = password;
    }

    const response = await apiFetch(`${API_URL}/plugin/email/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      setError(await readError(response));
      setSaving(false);
      return;
    }
    const json = (await response.json()) as { data?: EmailSettings };
    setSettings(json.data ?? null);
    setPassword("");
    setMessage("Email settings saved.");
    setSaving(false);
  };

  const sendTestEmail = async () => {
    setTesting(true);
    setError("");
    setMessage("");
    const response = await apiFetch(`${API_URL}/plugin/email/test`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        to: testTo.trim(),
        subject: testSubject.trim(),
        text: testBody.trim(),
      }),
    });
    if (!response.ok) {
      setError(await readError(response));
      setTesting(false);
      return;
    }
    setMessage("Test email sent.");
    setTesting(false);
  };

  if (loading) {
    return <div className="text-lg text-ink-500 dark:text-slate-300">Loading email provider...</div>;
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Email Provider"
        subtitle="Configure SMTP delivery, manage credentials, and send a test email."
      />

      {error ? (
        <SurfaceCard className="border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          {error}
        </SurfaceCard>
      ) : null}
      {message ? (
        <SurfaceCard className="border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-200">
          {message}
        </SurfaceCard>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        <SurfaceCard className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-ink-900 dark:text-white">SMTP configuration</h2>
              <p className="text-sm text-ink-500 dark:text-slate-400">
                Configure the outbound provider used for password reset links and system notices.
              </p>
            </div>
            <button
              type="button"
              className={buttonClass}
              onClick={() => void loadSettings()}
              disabled={!canRead?.can}
              data-testid="email-refresh"
            >
              Refresh
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              className={inputClass}
              value={host}
              onChange={(event) => setHost(event.target.value)}
              placeholder="SMTP host"
              disabled={!canUpdate?.can}
              data-testid="email-host"
            />
            <input
              className={inputClass}
              value={port}
              onChange={(event) => setPort(Number(event.target.value))}
              placeholder="Port"
              type="number"
              disabled={!canUpdate?.can}
              data-testid="email-port"
            />
            <select
              className={inputClass}
              value={secure ? "secure" : "starttls"}
              onChange={(event) => setSecure(event.target.value === "secure")}
              disabled={!canUpdate?.can}
              data-testid="email-secure"
            >
              <option value="starttls">STARTTLS (recommended)</option>
              <option value="secure">SSL/TLS</option>
            </select>
            <input
              className={inputClass}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="Username"
              disabled={!canUpdate?.can}
              data-testid="email-username"
            />
            <input
              className={inputClass}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={settings?.hasPassword ? "Password (stored)" : "Password"}
              type="password"
              disabled={!canUpdate?.can}
              data-testid="email-password"
            />
            <input
              className={inputClass}
              value={fromEmail}
              onChange={(event) => setFromEmail(event.target.value)}
              placeholder="From email"
              disabled={!canUpdate?.can}
              data-testid="email-from-email"
            />
            <input
              className={inputClass}
              value={fromName}
              onChange={(event) => setFromName(event.target.value)}
              placeholder="From name"
              disabled={!canUpdate?.can}
              data-testid="email-from-name"
            />
            <input
              className={inputClass}
              value={replyTo}
              onChange={(event) => setReplyTo(event.target.value)}
              placeholder="Reply-to (optional)"
              disabled={!canUpdate?.can}
              data-testid="email-reply-to"
            />
          </div>

          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => void saveSettings()}
            disabled={!canUpdate?.can || saving}
            title={canUpdate?.reason}
            data-testid="email-save"
          >
            Save settings
          </button>
          {!canUpdate?.can ? (
            <p className="text-xs text-ink-500 dark:text-slate-400">
              Read-only: {canUpdate?.reason ?? "Missing permission: email.settings:update"}
            </p>
          ) : null}
        </SurfaceCard>

        <SurfaceCard className="space-y-4 p-5">
          <h2 className="text-lg font-bold text-ink-900 dark:text-white">Send test email</h2>
          <p className="text-sm text-ink-500 dark:text-slate-400">
            Send a delivery test to validate credentials and outbound routing.
          </p>
          <input
            className={inputClass}
            value={testTo}
            onChange={(event) => setTestTo(event.target.value)}
            placeholder="Recipient email"
            disabled={!canSend?.can}
            data-testid="email-test-to"
          />
          <input
            className={inputClass}
            value={testSubject}
            onChange={(event) => setTestSubject(event.target.value)}
            placeholder="Subject"
            disabled={!canSend?.can}
            data-testid="email-test-subject"
          />
          <textarea
            className={`${inputClass} min-h-[140px]`}
            value={testBody}
            onChange={(event) => setTestBody(event.target.value)}
            placeholder="Email body"
            disabled={!canSend?.can}
            data-testid="email-test-body"
          />
          <button
            type="button"
            className={primaryButtonClass}
            onClick={() => void sendTestEmail()}
            disabled={!canSend?.can || testing || !testTo.trim()}
            title={canSend?.reason}
            data-testid="email-test-send"
          >
            Send test
          </button>
          {!canSend?.can ? (
            <p className="text-xs text-ink-500 dark:text-slate-400">
              Read-only: {canSend?.reason ?? "Missing permission: email:send"}
            </p>
          ) : null}
        </SurfaceCard>
      </div>
    </div>
  );
};
