import { execSync } from "node:child_process";
import type { DatabaseSync } from "node:sqlite";

type ProposalLike = {
  id: string;
  status?: string;
  retestStatus?: string | null;
  retestError?: string | null;
  retestCommand?: string | null;
};

type GenerationJobLike<TProposal extends ProposalLike> = {
  id: string;
  status: string;
  result: {
    intelligentFixProposals?: TProposal[];
  } | null;
};

export const retestQaIntelligentFixProposal = <
  TProposal extends ProposalLike,
  TJob extends GenerationJobLike<TProposal>,
>(input: {
  db: DatabaseSync;
  payload: {
    generationJobId: string;
    proposalId: string;
    requestedByUserId: string;
  };
  getGenerationJob: (jobId: string) => TJob;
  buildRetestCommand: (proposal: TProposal) => string;
  runRetest?: (command: string) => { ok: boolean; error: string | null };
  executionMode: "stub" | "shell";
  workspaceRoot: string;
  executionTimeoutMs: number;
  mapRetestedProposal: (
    proposal: TProposal,
    update: {
      retestStatus: string;
      retestAt: string;
      retestError: string | null;
      retestCommand: string;
    },
  ) => TProposal;
  recordQaEvent: (event: {
    runId: string;
    action: string;
    actorUserId?: string | null;
    payload?: Record<string, unknown>;
  }) => void;
}): TJob => {
  const job = input.getGenerationJob(input.payload.generationJobId);
  if (job.status !== "completed" || !job.result) {
    throw new Error("qa_generation_job_not_ready");
  }
  const proposals = job.result.intelligentFixProposals ?? [];
  const proposalIndex = proposals.findIndex((proposal) => proposal.id === input.payload.proposalId);
  if (proposalIndex < 0) {
    throw new Error("qa_intelligent_fix_proposal_not_found");
  }
  const proposal = proposals[proposalIndex]!;
  if (proposal.status !== "applied") {
    throw new Error("qa_intelligent_fix_proposal_not_applied");
  }

  const retestCommand = input.buildRetestCommand(proposal);
  let retestStatus = "passed";
  let retestError: string | null = null;

  if (input.executionMode === "shell") {
    if (input.runRetest) {
      const result = input.runRetest(retestCommand);
      if (!result.ok) {
        retestStatus = "failed";
        retestError = result.error;
      }
    } else {
      try {
        execSync(retestCommand, {
          cwd: input.workspaceRoot,
          timeout: input.executionTimeoutMs,
          maxBuffer: 5 * 1024 * 1024,
          stdio: "pipe",
          env: {
            ...process.env,
            CI: process.env.CI ?? "1",
          },
        });
      } catch (error) {
        retestStatus = "failed";
        retestError = error instanceof Error ? error.message : "Retest failed";
      }
    }
  }

  const retestAt = new Date().toISOString();
  const nextProposal = input.mapRetestedProposal(proposal, {
    retestStatus,
    retestAt,
    retestError,
    retestCommand,
  });
  const nextProposals = [...proposals];
  nextProposals[proposalIndex] = nextProposal;
  input.db
    .prepare(
      `UPDATE qa_generation_jobs
       SET result_json = ?, updated_at = ?
       WHERE id = ?`,
    )
    .run(
      JSON.stringify({
        ...job.result,
        intelligentFixProposals: nextProposals,
      }),
      retestAt,
      job.id,
    );
  input.recordQaEvent({
    runId: `generation_${job.id}`,
    action: "qa.generation.intelligent_retest.completed",
    actorUserId: input.payload.requestedByUserId,
    payload: {
      generationJobId: job.id,
      proposalId: proposal.id,
      retestStatus,
      retestError,
    },
  });
  return input.getGenerationJob(job.id);
};
