export const renderApiHomePage = (input: {
  webUrl: string;
  configSource: "env" | "db";
  databaseProvider: "sqlite" | "postgres" | "supabase-direct";
  databaseReady: boolean;
}) => {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Enterprise API</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; background: #f8fafc; color: #0f172a; }
      .wrap { max-width: 860px; margin: 0 auto; padding: 32px 20px; }
      .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 20px; box-shadow: 0 10px 30px rgba(15, 23, 42, 0.06); }
      h1 { margin: 0 0 8px; font-size: 1.6rem; }
      p { margin: 8px 0; color: #334155; }
      ul { margin: 12px 0 0; padding-left: 18px; }
      li { margin: 8px 0; }
      code { background: #f1f5f9; padding: 1px 6px; border-radius: 6px; }
      a { color: #2563eb; text-decoration: none; }
      a:hover { text-decoration: underline; }
      .meta { margin-top: 14px; font-size: 0.92rem; color: #475569; }
    </style>
  </head>
  <body>
    <main class="wrap">
      <section class="card">
        <h1>Enterprise API is running</h1>
        <p>This is the backend service for the admin console.</p>
        <ul>
          <li><a href="/health"><code>GET /health</code></a> - service and database health</li>
          <li><a href="/config/public"><code>GET /config/public</code></a> - runtime public config</li>
          <li><a href="/metrics"><code>GET /metrics</code></a> - Prometheus metrics</li>
        </ul>
        <div class="meta">
          <div>Web URL: <code>${input.webUrl}</code></div>
          <div>Config source: <code>${input.configSource}</code></div>
          <div>Database: <code>${input.databaseProvider}</code> (${input.databaseReady ? "ready" : "not ready"})</div>
        </div>
      </section>
    </main>
  </body>
</html>`;
};
