import type { DatabaseSync } from "node:sqlite";
import { buildE2eUiTestCommand } from "./qaRunnerRuntimeConfig";

type QaAiExecutionStatus = "queued" | "running" | "completed" | "failed" | "cancelled";

export const normalizeQaPlaywrightCommand = (workspaceRoot: string, command: string): string => {
  const fallback = buildE2eUiTestCommand(workspaceRoot);
  const trimmed = command.trim();
  if (!trimmed) {
    return fallback;
  }

  if (trimmed.startsWith("npx playwright test")) {
    const grepMatch = trimmed.match(/--grep\s+("([^"]+)"|'([^']+)'|([^\s]+))/);
    const grepPatternRaw = grepMatch?.[2] ?? grepMatch?.[3] ?? grepMatch?.[4] ?? "";
    if (grepPatternRaw) {
      return buildE2eUiTestCommand(workspaceRoot, grepPatternRaw);
    }
    return fallback;
  }

  if (trimmed.includes("-w @enterprise/e2e-ui") || trimmed.includes("--workspace=@enterprise/e2e-ui")) {
    const grepMatch = trimmed.match(/--grep\s+("([^"]+)"|'([^']+)'|([^\s]+))/);
    const grepPatternRaw = grepMatch?.[2] ?? grepMatch?.[3] ?? grepMatch?.[4] ?? "";
    return buildE2eUiTestCommand(workspaceRoot, grepPatternRaw || undefined);
  }

  if (trimmed.includes("npm --prefix") && trimmed.includes(" run test")) {
    const grepMatch = trimmed.match(/--grep\s+("([^"]+)"|'([^']+)'|([^\s]+))/);
    const grepPatternRaw = grepMatch?.[2] ?? grepMatch?.[3] ?? grepMatch?.[4] ?? "";
    return buildE2eUiTestCommand(workspaceRoot, grepPatternRaw || undefined);
  }

  if (trimmed.includes("--ui")) {
    return trimmed.replace(/\s--ui\b/g, "").trim() || fallback;
  }

  return trimmed;
};

export const finalizeQaAiExecution = async (input: {
  db: DatabaseSync;
  runId: string;
  executionJobId: string;
  command: string;
  executedByUserId: string;
  executionMode: "stub" | "shell";
  runShellCommand: (command: string) => Promise<{ stdout: string; stderr: string; exitCode: number | null }>;
  recordQaEvent: (event: any) => void;
}): Promise<void> => {
  let reportRef = `qa://playwright/${input.runId}/${input.executionJobId}/report.json`;
  let traceRef = `qa://playwright/${input.runId}/${input.executionJobId}/trace.zip`;
  let videoRef = `qa://playwright/${input.runId}/${input.executionJobId}/video.webm`;
  let errorMessage: string | undefined;
  let finalStatus: QaAiExecutionStatus = "completed";

  if (input.executionMode === "shell") {
    try {
      await input.runShellCommand(input.command);
      reportRef = `file:e2e/ui/playwright-report/index.html`;
      traceRef = `file:e2e/ui/test-results`;
      videoRef = `file:e2e/ui/test-results`;
    } catch (error) {
      const message = error instanceof Error ? error.message : "Playwright execution failed";
      const canRetryWithoutGrep = input.command.includes("--grep") && message.includes("No tests found");
      if (canRetryWithoutGrep) {
        const fallbackCommand = input.command.replace(/\s--grep\s+("([^"]+)"|'([^']+)'|([^\s]+))/, "");
        try {
          await input.runShellCommand(fallbackCommand);
          reportRef = `file:e2e/ui/playwright-report/index.html`;
          traceRef = `file:e2e/ui/test-results`;
          videoRef = `file:e2e/ui/test-results`;
        } catch (fallbackError) {
          finalStatus = "failed";
          errorMessage = fallbackError instanceof Error ? fallbackError.message : "Playwright execution failed";
        }
      } else {
        finalStatus = "failed";
        errorMessage = message;
      }
    }
  }

  const completedAt = new Date().toISOString();
  input.db
    .prepare(
      `UPDATE qa_ai_execution_jobs
       SET status = ?, report_ref = ?, trace_ref = ?, video_ref = ?, error = ?, completed_at = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(finalStatus, reportRef, traceRef, videoRef, errorMessage ?? null, completedAt, completedAt, input.executionJobId);

  input.db
    .prepare("UPDATE qa_runs SET status = ?, updated_at = ? WHERE id = ?")
    .run(finalStatus === "failed" ? "failed" : "in_progress", completedAt, input.runId);

  input.recordQaEvent({
    runId: input.runId,
    action: "qa.ai.executed",
    actorUserId: input.executedByUserId,
    payload: {
      executionJobId: input.executionJobId,
      status: finalStatus,
      reportRef,
      traceRef,
      videoRef,
      error: errorMessage ?? null,
    },
  });
};
