import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { buildQaIntelligentReview, getQaSuggestionModelMetadata } from "./qaRunnerIntelligentReview";
import { buildQaIntelligentFixProposals } from "./qaRunnerIntelligentFixProposals";
import { retestQaIntelligentFixProposal } from "./qaRunnerIntelligentFixRetest";

test("intelligent review + fix proposals build deterministic outputs", () => {
  const review = buildQaIntelligentReview({
    review: {
      score: 82,
      issues: [
        { ruleId: "selector.ambiguous_has_text", filePath: "e2e/ui/tests/admin.spec.ts" },
        { ruleId: "stability.wait_for_timeout", filePath: "e2e/ui/tests/settings.spec.ts" },
      ],
    },
    tests: [{ filePath: "e2e/ui/tests/admin.spec.ts" }],
    maxSuggestions: 5,
    createSuggestionId: (() => {
      let seq = 0;
      return () => `s_${++seq}`;
    })(),
    metadata: getQaSuggestionModelMetadata({} as NodeJS.ProcessEnv),
  });

  assert.ok(review.suggestions.length >= 2);
  const proposals = buildQaIntelligentFixProposals({
    intelligentReview: review,
    maxProposals: 10,
    createFixId: (() => {
      let seq = 0;
      return () => `f_${++seq}`;
    })(),
    mapProposal: (proposal) => proposal,
  });
  assert.ok(proposals.length >= 2);
  assert.equal(proposals[0]?.status, "pending");
});

test("retestQaIntelligentFixProposal updates proposal status and records event", () => {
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
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO qa_generation_jobs (
      id, requested_by_user_id, prompt, scope_json, status, result_json, error, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
  ).run(
    "job_retest_1",
    "user_1",
    "prompt",
    "{}",
    "completed",
    JSON.stringify({
      intelligentFixProposals: [
        {
          id: "proposal_1",
          status: "applied",
          filePath: "e2e/ui/tests/admin.spec.ts",
          category: "selector_stability",
          changeType: "test_only",
          applyError: null,
        },
      ],
    }),
    now,
    now,
  );

  const events: string[] = [];
  const getJob = (jobId: string) => {
    const row = db.prepare("SELECT * FROM qa_generation_jobs WHERE id = ?").get(jobId) as Record<string, unknown>;
    return {
      id: String(row.id),
      status: String(row.status),
      result: row.result_json ? (JSON.parse(String(row.result_json)) as { intelligentFixProposals?: any[] }) : null,
    };
  };

  const updated = retestQaIntelligentFixProposal({
    db,
    payload: {
      generationJobId: "job_retest_1",
      proposalId: "proposal_1",
      requestedByUserId: "user_2",
    },
    getGenerationJob: getJob,
    buildRetestCommand: () => "pnpm playwright test",
    runRetest: () => ({ ok: false, error: "simulated_fail" }),
    executionMode: "shell",
    workspaceRoot: process.cwd(),
    executionTimeoutMs: 1000,
    mapRetestedProposal: (proposal, update) => ({
      ...proposal,
      retestStatus: update.retestStatus,
      retestAt: update.retestAt,
      retestError: update.retestError,
      retestCommand: update.retestCommand,
    }),
    recordQaEvent: (event) => events.push(event.action),
  });

  const proposal = updated.result?.intelligentFixProposals?.[0] as any;
  assert.equal(proposal.retestStatus, "failed");
  assert.equal(proposal.retestError, "simulated_fail");
  assert.ok(String(proposal.retestCommand).includes("playwright"));
  assert.deepEqual(events, ["qa.generation.intelligent_retest.completed"]);
});
