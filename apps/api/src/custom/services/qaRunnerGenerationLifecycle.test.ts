import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createQaGenerationJob } from "./qaRunnerGenerationJobCreate";
import { loadQaGeneratedTests } from "./qaRunnerGeneratedTests";

type TestType = "ui_functional" | "security";

const setupDb = (): DatabaseSync => {
  const db = new DatabaseSync(":memory:");
  db.exec(`
    CREATE TABLE qa_generation_jobs (
      id TEXT PRIMARY KEY,
      requested_by_user_id TEXT NOT NULL,
      prompt TEXT NOT NULL,
      scope_json TEXT NOT NULL,
      status TEXT NOT NULL,
      result_json TEXT,
      error TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);
  return db;
};

test("createQaGenerationJob persists completed job and loadQaGeneratedTests returns artifacts", () => {
  const db = setupDb();
  const events: string[] = [];

  const getJob = (jobId: string) => {
    const row = db.prepare("SELECT * FROM qa_generation_jobs WHERE id = ?").get(jobId) as Record<string, unknown> | undefined;
    assert.ok(row);
    return {
      id: String(row.id),
      status: String(row.status),
      result: row.result_json ? (JSON.parse(String(row.result_json)) as { tests?: unknown[] }) : null,
    };
  };

  const job = createQaGenerationJob<TestType, { title: string; priority: string; playwrightTags?: string[] }, { id: string }, ReturnType<typeof getJob>>({
    db,
    payload: {
      requestedByUserId: "user_1",
      prompt: "Generate a smoke suite",
      scope: { pluginIds: ["campaign-pipelines"] },
      selectedTestTypes: ["ui_functional", "security"],
    },
    createJobId: () => "job_1",
    generateCasesFromPrompt: () => ({
      suiteName: "Generated QA - campaign-pipelines",
      cases: [{ title: "happy path", priority: "high", playwrightTags: ["@smoke"] }],
    }),
    normalizeTestTypes: (types) => types ?? ["ui_functional"],
    buildGeneratedTests: () => [{ id: "test_1" }],
    getGenerationJob: getJob,
    recordQaEvent: (event) => {
      events.push(event.action);
    },
  });

  assert.equal(job.id, "job_1");
  assert.equal(job.status, "completed");
  assert.deepEqual(events, ["qa.generation.completed"]);

  const loadedEvents: string[] = [];
  const loaded = loadQaGeneratedTests({
    generationJobId: "job_1",
    loadedByUserId: "user_2",
    getGenerationJob: getJob,
    ensureRunExists: () => undefined,
    recordQaEvent: (event) => loadedEvents.push(event.action),
  });

  assert.equal(loaded.generationJobId, "job_1");
  assert.equal(loaded.loadedCount, 1);
  assert.equal(loaded.tests.length, 1);
  assert.deepEqual(loadedEvents, ["qa.tests.loaded"]);
});

test("createQaGenerationJob persists failed job and loadQaGeneratedTests blocks non-completed jobs", () => {
  const db = setupDb();

  const getJob = (jobId: string) => {
    const row = db.prepare("SELECT * FROM qa_generation_jobs WHERE id = ?").get(jobId) as Record<string, unknown> | undefined;
    assert.ok(row);
    return {
      id: String(row.id),
      status: String(row.status),
      result: row.result_json ? (JSON.parse(String(row.result_json)) as { tests?: unknown[] }) : null,
    };
  };

  const job = createQaGenerationJob<TestType, { title: string; priority: string }, { id: string }, ReturnType<typeof getJob>>({
    db,
    payload: {
      requestedByUserId: "user_1",
      prompt: "Generate",
      scope: {},
      selectedTestTypes: ["ui_functional"],
    },
    createJobId: () => "job_2",
    generateCasesFromPrompt: () => {
      throw new Error("generation_failed");
    },
    normalizeTestTypes: (types) => types ?? ["ui_functional"],
    buildGeneratedTests: () => [{ id: "test_never" }],
    getGenerationJob: getJob,
    recordQaEvent: () => undefined,
  });

  assert.equal(job.id, "job_2");
  assert.equal(job.status, "failed");
  assert.throws(
    () =>
      loadQaGeneratedTests({
        generationJobId: "job_2",
        loadedByUserId: "user_2",
        getGenerationJob: getJob,
        ensureRunExists: () => undefined,
        recordQaEvent: () => undefined,
      }),
    /qa_generation_job_not_ready/,
  );
});
