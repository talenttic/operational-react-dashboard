import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

type FixProposalLike = {
  id: string;
  filePath: string;
  category: string;
  changeType: string;
  status?: string;
  applyError?: string | null;
};

type GenerationJobLike<TProposal extends FixProposalLike> = {
  id: string;
  status: string;
  result: {
    intelligentFixProposals?: TProposal[];
  } | null;
};

const applyQaSelectorStabilityFix = (absFilePath: string): { changed: boolean; reason?: string } => {
  let source = "";
  try {
    source = readFileSync(absFilePath, "utf8");
  } catch {
    return { changed: false, reason: "file_read_failed" };
  }
  let updated = source;
  const replacements: Array<{ from: RegExp; to: string }> = [
    {
      from: /page\.locator\('a:has-text\("Settings"\)'\)/g,
      to: `page.locator('a.inline-flex.rounded-xl.bg-brand-500[href="/settings"]').first()`,
    },
    {
      from: /page\.locator\('a:has-text\("Admin"\)'\)/g,
      to: `page.locator('a.inline-flex.rounded-xl.bg-brand-500[href="/admin"]').first()`,
    },
    {
      from: /page\.locator\('a:has-text\("RBAC"\)'\)/g,
      to: `page.locator('a.inline-flex.rounded-xl.bg-brand-500[href="/admin/rbac"]').first()`,
    },
  ];
  for (const replacement of replacements) {
    updated = updated.replace(replacement.from, replacement.to);
  }
  if (updated === source) {
    return { changed: false, reason: "no_known_selector_pattern_found" };
  }
  try {
    writeFileSync(absFilePath, updated, "utf8");
    return { changed: true };
  } catch {
    return { changed: false, reason: "file_write_failed" };
  }
};

export const applyQaIntelligentFixProposal = <
  TProposal extends FixProposalLike,
  TJob extends GenerationJobLike<TProposal>,
>(input: {
  db: DatabaseSync;
  payload: {
    generationJobId: string;
    proposalId: string;
    requestedByUserId: string;
  };
  getGenerationJob: (jobId: string) => TJob;
  mapUpdatedProposal: (proposal: TProposal, update: { status: string; appliedAt: string; applyError: string | null }) => TProposal;
  recordQaEvent: (event: {
    runId: string;
    action: string;
    actorUserId?: string | null;
    payload?: Record<string, unknown>;
  }) => void;
  cwd?: string;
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
  if (proposal.changeType !== "test_only" || proposal.category !== "selector_stability") {
    throw new Error("qa_intelligent_fix_proposal_not_supported");
  }
  const cwd = input.cwd ?? process.cwd();
  const absFilePath = path.resolve(cwd, proposal.filePath);
  const result = applyQaSelectorStabilityFix(absFilePath);
  const appliedAt = new Date().toISOString();
  const nextProposal = input.mapUpdatedProposal(proposal, {
    status: result.changed ? "applied" : "failed",
    appliedAt,
    applyError: result.changed ? null : result.reason ?? "apply_failed",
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
      appliedAt,
      job.id,
    );
  input.recordQaEvent({
    runId: `generation_${job.id}`,
    action: "qa.generation.intelligent_fixes.completed",
    actorUserId: input.payload.requestedByUserId,
    payload: {
      generationJobId: job.id,
      proposalId: proposal.id,
      status: nextProposal.status,
      applyError: nextProposal.applyError,
    },
  });
  return input.getGenerationJob(job.id);
};
