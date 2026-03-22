import type { Request, RequestHandler, Response } from "express";

interface MetricsOptions {
  enabled: boolean;
}

interface RouteStats {
  count: number;
  durationMsSum: number;
}

const escapeLabel = (value: string): string => value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');

const routeKey = (method: string, route: string, statusCode: number): string =>
  `${method}::${route}::${statusCode}`;

const aggregateKey = (method: string, route: string): string => `${method}::${route}`;

export class InMemoryHttpMetrics {
  private readonly requestCounters = new Map<string, number>();
  private readonly durationAggregates = new Map<string, RouteStats>();

  record(input: {
    method: string;
    route: string;
    statusCode: number;
    durationMs: number;
  }): void {
    const key = routeKey(input.method, input.route, input.statusCode);
    this.requestCounters.set(key, (this.requestCounters.get(key) ?? 0) + 1);

    const aggregate = aggregateKey(input.method, input.route);
    const current = this.durationAggregates.get(aggregate) ?? {
      count: 0,
      durationMsSum: 0,
    };
    current.count += 1;
    current.durationMsSum += Math.max(0, input.durationMs);
    this.durationAggregates.set(aggregate, current);
  }

  renderPrometheus(): string {
    const lines: string[] = [
      "# HELP enterprise_http_requests_total Total HTTP requests handled by the API.",
      "# TYPE enterprise_http_requests_total counter",
    ];

    for (const [key, value] of this.requestCounters.entries()) {
      const [method, route, statusCode] = key.split("::");
      lines.push(
        `enterprise_http_requests_total{method="${escapeLabel(method ?? "")}",route="${escapeLabel(route ?? "")}",status_code="${escapeLabel(statusCode ?? "")}"} ${value}`,
      );
    }

    lines.push(
      "# HELP enterprise_http_request_duration_ms_sum Sum of HTTP request durations in milliseconds.",
      "# TYPE enterprise_http_request_duration_ms_sum counter",
    );
    lines.push(
      "# HELP enterprise_http_request_duration_ms_count Count of HTTP request durations sampled.",
      "# TYPE enterprise_http_request_duration_ms_count counter",
    );

    for (const [key, stats] of this.durationAggregates.entries()) {
      const [method, route] = key.split("::");
      const labels = `method="${escapeLabel(method ?? "")}",route="${escapeLabel(route ?? "")}"`;
      lines.push(`enterprise_http_request_duration_ms_sum{${labels}} ${stats.durationMsSum.toFixed(3)}`);
      lines.push(`enterprise_http_request_duration_ms_count{${labels}} ${stats.count}`);
    }

    return `${lines.join("\n")}\n`;
  }
}

const getRouteLabel = (request: Request): string => {
  const routePath = request.route?.path;
  if (typeof routePath === "string" && routePath.trim()) {
    return routePath;
  }
  return request.path || "unknown";
};

export const createHttpMetrics = (
  options: MetricsOptions,
): {
  middleware: RequestHandler;
  handler: RequestHandler;
  enabled: boolean;
} => {
  const metrics = new InMemoryHttpMetrics();

  const middleware: RequestHandler = (req, res, next) => {
    if (!options.enabled) {
      next();
      return;
    }
    const startedAt = Date.now();
    res.on("finish", () => {
      metrics.record({
        method: req.method,
        route: getRouteLabel(req),
        statusCode: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });
    next();
  };

  const handler: RequestHandler = (_req: Request, res: Response) => {
    if (!options.enabled) {
      res.status(404).json({
        ok: false,
        error: "Metrics endpoint is disabled",
        errorInfo: {
          code: "metrics_disabled",
          message: "Metrics endpoint is disabled",
        },
      });
      return;
    }
    res.setHeader("Content-Type", "text/plain; version=0.0.4; charset=utf-8");
    res.status(200).send(metrics.renderPrometheus());
  };

  return {
    middleware,
    handler,
    enabled: options.enabled,
  };
};
