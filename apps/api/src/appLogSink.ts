import type { AppLogEntry } from "./appLogs";

export interface ExternalAppLogSinkConfig {
  enabled: boolean;
  endpoint: string;
  authToken?: string;
  timeoutMs: number;
  selfBaseUrl?: string;
  fetchImpl?: typeof fetch;
  logger?: Pick<Console, "warn">;
}

export interface AppLogSink {
  readonly enabled: boolean;
  emit: (entry: AppLogEntry) => Promise<void>;
}

const createNoopAppLogSink = (): AppLogSink => ({
  enabled: false,
  emit: async () => undefined,
});

const normalizeUrl = (value: string): URL | null => {
  try {
    return new URL(value);
  } catch {
    return null;
  }
};

const isSelfTarget = (endpoint: URL, selfBaseUrl: string | undefined): boolean => {
  if (!selfBaseUrl) {
    return false;
  }
  const self = normalizeUrl(selfBaseUrl);
  if (!self) {
    return false;
  }
  return endpoint.origin === self.origin;
};

class HttpAppLogSink implements AppLogSink {
  readonly enabled = true;
  private lastWarningAt = 0;

  constructor(
    private readonly endpoint: string,
    private readonly authToken: string,
    private readonly timeoutMs: number,
    private readonly fetchImpl: typeof fetch,
    private readonly logger: Pick<Console, "warn">,
  ) {}

  private warn(message: string): void {
    const now = Date.now();
    if (now - this.lastWarningAt < 60_000) {
      return;
    }
    this.lastWarningAt = now;
    this.logger.warn(message);
  }

  async emit(entry: AppLogEntry): Promise<void> {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      "x-app-log-sink-delivery": "1",
    };
    if (this.authToken) {
      headers.Authorization = `Bearer ${this.authToken}`;
    }

    try {
      const response = await this.fetchImpl(this.endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          sentAt: new Date().toISOString(),
          entry,
        }),
        signal: AbortSignal.timeout(Math.max(250, this.timeoutMs)),
      });
      if (!response.ok) {
        this.warn(
          `App log external sink delivery failed with status ${response.status} (${response.statusText})`,
        );
      }
    } catch (error) {
      this.warn(
        `App log external sink delivery failed: ${
          error instanceof Error ? error.message : "unknown_error"
        }`,
      );
    }
  }
}

export const createExternalAppLogSink = (config: ExternalAppLogSinkConfig): AppLogSink => {
  if (!config.enabled) {
    return createNoopAppLogSink();
  }

  const endpoint = config.endpoint.trim();
  if (!endpoint) {
    config.logger?.warn("APP_LOG_EXTERNAL_SINK_ENABLED is true but APP_LOG_EXTERNAL_SINK_URL is empty");
    return createNoopAppLogSink();
  }

  const endpointUrl = normalizeUrl(endpoint);
  if (!endpointUrl) {
    config.logger?.warn("APP_LOG_EXTERNAL_SINK_URL is invalid. External sink disabled.");
    return createNoopAppLogSink();
  }

  if (isSelfTarget(endpointUrl, config.selfBaseUrl)) {
    config.logger?.warn(
      "APP_LOG_EXTERNAL_SINK_URL points to this API origin. External sink disabled to prevent recursion.",
    );
    return createNoopAppLogSink();
  }

  const fetchImpl = config.fetchImpl ?? globalThis.fetch;
  return new HttpAppLogSink(
    endpointUrl.toString(),
    config.authToken?.trim() ?? "",
    Math.max(250, Math.floor(config.timeoutMs)),
    fetchImpl,
    config.logger ?? console,
  );
};
