import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { Router } from "express";
import nodemailer from "nodemailer";
import type { ApiPluginContext, ApiPluginDefinition } from "../../plugins/types";

type EmailSettingsRecord = {
  id: string;
  provider: "smtp";
  host: string | null;
  port: number | null;
  secure: number | null;
  username: string | null;
  passwordEncrypted: string | null;
  fromEmail: string | null;
  fromName: string | null;
  replyTo: string | null;
  createdAt: string;
  updatedAt: string;
};

type EmailSettingsResponse = {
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

type EmailSettingsInput = {
  host: string;
  port: number;
  secure: boolean;
  username?: string;
  password?: string;
  fromEmail: string;
  fromName?: string;
  replyTo?: string;
};

type EmailSendInput = {
  to: string;
  subject: string;
  text?: string;
  html?: string;
};

const deriveEncryptionKey = (sqlitePath: string): Buffer => {
  const configured = process.env.EMAIL_PROVIDER_ENCRYPTION_KEY?.trim();
  const material = configured && configured.length > 0 ? configured : `dev-key:${sqlitePath}`;
  return createHash("sha256").update(material).digest();
};

const encryptSecret = (plain: string | null, sqlitePath: string): string | null => {
  if (!plain) {
    return null;
  }
  const key = deriveEncryptionKey(sqlitePath);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
};

const decryptSecret = (encrypted: string | null, sqlitePath: string): string | null => {
  if (!encrypted) {
    return null;
  }
  const [ivRaw, tagRaw, cipherRaw] = encrypted.split(":");
  if (!ivRaw || !tagRaw || !cipherRaw) {
    return null;
  }
  try {
    const key = deriveEncryptionKey(sqlitePath);
    const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(ivRaw, "base64"));
    decipher.setAuthTag(Buffer.from(tagRaw, "base64"));
    const plain = Buffer.concat([
      decipher.update(Buffer.from(cipherRaw, "base64")),
      decipher.final(),
    ]);
    return plain.toString("utf8");
  } catch {
    return null;
  }
};

class SqliteEmailProviderStore {
  private readonly db: DatabaseSync;

  constructor(private readonly sqlitePath: string) {
    this.db = new DatabaseSync(sqlitePath);
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS email_settings (
        id TEXT PRIMARY KEY,
        provider TEXT NOT NULL,
        host TEXT,
        port INTEGER,
        secure INTEGER,
        username TEXT,
        password_encrypted TEXT,
        from_email TEXT,
        from_name TEXT,
        reply_to TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    this.ensureDefault();
  }

  private ensureDefault() {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO email_settings (
            id, provider, host, port, secure, username, password_encrypted, from_email, from_name, reply_to,
            created_at, updated_at
          ) VALUES ('email_settings', 'smtp', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, ?, ?)
          ON CONFLICT(id) DO NOTHING
        `,
      )
      .run(now, now);
  }

  getSettings(): EmailSettingsRecord {
    return this.db
      .prepare(
        `
          SELECT
            id,
            provider,
            host,
            port,
            secure,
            username,
            password_encrypted AS passwordEncrypted,
            from_email AS fromEmail,
            from_name AS fromName,
            reply_to AS replyTo,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM email_settings
          WHERE id = 'email_settings'
        `,
      )
      .get() as EmailSettingsRecord;
  }

  upsertSettings(input: EmailSettingsInput): EmailSettingsRecord {
    const existing = this.getSettings();
    const now = new Date().toISOString();
    const encryptedPassword =
      input.password === undefined ? existing.passwordEncrypted : encryptSecret(input.password, this.sqlitePath);

    this.db
      .prepare(
        `
          UPDATE email_settings
          SET
            provider = 'smtp',
            host = ?,
            port = ?,
            secure = ?,
            username = ?,
            password_encrypted = ?,
            from_email = ?,
            from_name = ?,
            reply_to = ?,
            updated_at = ?
          WHERE id = 'email_settings'
        `,
      )
      .run(
        input.host,
        input.port,
        input.secure ? 1 : 0,
        input.username ?? null,
        encryptedPassword,
        input.fromEmail,
        input.fromName ?? null,
        input.replyTo ?? null,
        now,
      );

    return this.getSettings();
  }

  getDecryptedPassword(): string | null {
    const settings = this.getSettings();
    return decryptSecret(settings.passwordEncrypted, this.sqlitePath);
  }
}

const buildSmtpTransport = (settings: EmailSettingsRecord, password: string | null) => {
  if (!settings.host || !settings.port || !settings.fromEmail) {
    throw new Error("email_not_configured");
  }

  const auth =
    settings.username || password
      ? {
          user: settings.username ?? "",
          pass: password ?? "",
        }
      : undefined;

  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: Boolean(settings.secure),
    auth,
  });
};

export const createEmailProvider = (sqlitePath: string) => {
  const store = new SqliteEmailProviderStore(sqlitePath);

  const getSettingsResponse = (): EmailSettingsResponse => {
    const settings = store.getSettings();
    return {
      provider: "smtp",
      host: settings.host ?? "",
      port: settings.port ?? 0,
      secure: Boolean(settings.secure),
      username: settings.username ?? "",
      fromEmail: settings.fromEmail ?? "",
      fromName: settings.fromName ?? "",
      replyTo: settings.replyTo ?? "",
      hasPassword: Boolean(settings.passwordEncrypted),
      updatedAt: settings.updatedAt,
    };
  };

  const sendMail = async (payload: EmailSendInput) => {
    const settings = store.getSettings();
    const password = store.getDecryptedPassword();
    const transport = buildSmtpTransport(settings, password);
    const fromName = settings.fromName?.trim();
    const fromEmail = settings.fromEmail ?? "";
    const from = fromName ? `${fromName} <${fromEmail}>` : fromEmail;
    await transport.sendMail({
      from,
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      replyTo: settings.replyTo ?? undefined,
    });
  };

  const sendPasswordResetLink = async (input: { to: string; url: string }) => {
    const text = `A password reset was requested for your account.\n\nReset your password: ${input.url}\n\nIf you did not request this, you can ignore this email.`;
    const html = `<p>A password reset was requested for your account.</p><p><a href="${input.url}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`;
    await sendMail({ to: input.to, subject: "Reset your password", text, html });
  };

  return {
    store,
    getSettingsResponse,
    sendMail,
    sendPasswordResetLink,
  };
};

const isSettingsPayload = (body: unknown): body is EmailSettingsInput => {
  if (!body || typeof body !== "object") {
    return false;
  }
  const payload = body as Record<string, unknown>;
  return (
    typeof payload.host === "string" &&
    typeof payload.port === "number" &&
    typeof payload.secure === "boolean" &&
    typeof payload.fromEmail === "string" &&
    (payload.username === undefined || typeof payload.username === "string") &&
    (payload.password === undefined || typeof payload.password === "string") &&
    (payload.fromName === undefined || typeof payload.fromName === "string") &&
    (payload.replyTo === undefined || typeof payload.replyTo === "string")
  );
};

const isSendPayload = (body: unknown): body is EmailSendInput => {
  if (!body || typeof body !== "object") {
    return false;
  }
  const payload = body as Record<string, unknown>;
  return (
    typeof payload.to === "string" &&
    typeof payload.subject === "string" &&
    (payload.text === undefined || typeof payload.text === "string") &&
    (payload.html === undefined || typeof payload.html === "string")
  );
};

const buildRouter = (context: ApiPluginContext) => {
  const router = Router();
  const provider = createEmailProvider(context.sqlitePath);

  router.get("/settings", context.guards.permission("email.settings:list"), (_req, res) => {
    res.json({ data: provider.getSettingsResponse() });
  });

  router.put(
    "/settings",
    context.guards.permission("email.settings:update"),
    context.validateBody(isSettingsPayload, {
      code: "email_settings_invalid",
      message: "Email settings payload is invalid.",
    }),
    (req, res) => {
      const settings = provider.store.upsertSettings(req.body as EmailSettingsInput);
      res.json({
        ok: true,
        data: provider.getSettingsResponse(),
        meta: { updatedAt: settings.updatedAt },
      });
    },
  );

  router.post(
    "/test",
    context.guards.permission("email:send"),
    context.validateBody(isSendPayload, {
      code: "email_send_invalid",
      message: "Email test payload is invalid.",
    }),
    async (req, res) => {
      try {
        await provider.sendMail(req.body as EmailSendInput);
        res.json({ ok: true });
      } catch (error) {
        const message = error instanceof Error ? error.message : "email_send_failed";
        res.status(400).json({
          ok: false,
          error: "Unable to send email.",
          errorInfo: { code: "email_send_failed", message },
        });
      }
    },
  );

  return router;
};

export const emailProviderApiPlugin: ApiPluginDefinition = {
  id: "email-provider",
  mountPath: "/plugin/email",
  register: (app, context) => {
    app.use("/plugin/email", buildRouter(context));
  },
};
