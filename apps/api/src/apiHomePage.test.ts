import assert from "node:assert/strict";
import { test } from "node:test";
import { renderApiHomePage } from "./apiHomePage";

test("renderApiHomePage includes runtime status metadata", () => {
  const html = renderApiHomePage({
    webUrl: "http://localhost:4173",
    configSource: "db",
    databaseProvider: "postgres",
    databaseReady: false,
  });

  assert.equal(html.includes("Enterprise API is running"), true);
  assert.equal(html.includes("Web URL: <code>http://localhost:4173</code>"), true);
  assert.equal(html.includes("Config source: <code>db</code>"), true);
  assert.equal(html.includes("Database: <code>postgres</code> (not ready)"), true);
});
