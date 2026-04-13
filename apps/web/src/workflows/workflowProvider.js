import { createLogEvent } from "@shared/logging";
const workflowStepsById = {
    "summarize-contract": ["input.validated", "summary.generated", "run.completed"],
    "change-release": [
        "change.validated",
        "risk.policy.evaluated",
        "approval.chain.checked",
        "release.window.confirmed",
        "deploy.executed",
        "compliance.logged",
    ],
    "incident-recovery": [
        "incident.classified",
        "oncall.notified",
        "runbook.executed",
        "destructive.gate.checked",
        "incident.resolved",
        "postmortem.created",
    ],
    "access-offboarding": [
        "accounts.discovered",
        "review.tasks.created",
        "approval.checked",
        "revocations.executed",
        "compliance.report.generated",
    ],
    "marketing-compliance-broadcast": [
        "compliance.checklist.validated",
        "regional.policy.evaluated",
        "legal.approval.gated",
        "assets.published",
        "evidence.bundle.generated",
    ],
    "vendor-asset-ingest-enrichment": [
        "asset.ingested",
        "asset.classified",
        "content.policy.evaluated",
        "restricted.approval.gated",
        "rag.index.enqueued",
        "retrieval.artifacts.emitted",
    ],
    "creative-optimization-loop": [
        "analytics.imported",
        "variant.performance.correlated",
        "historical.winners.retrieved",
        "recommendations.generated",
        "change.proposals.created",
        "approved.optimizations.applied",
    ],
};
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const buildWorkflowProvider = (onLog) => {
    return {
        execute: async (payload) => {
            const correlationId = crypto.randomUUID();
            onLog(createLogEvent({
                direction: "out",
                source: "workflowProvider",
                event: "workflow_execute",
                payload,
                correlationId,
            }));
            const steps = workflowStepsById[payload.workflowId] ?? ["workflow.received", "workflow.completed"];
            for (let index = 0; index < steps.length; index += 1) {
                const step = steps[index];
                onLog(createLogEvent({
                    direction: "in",
                    source: "workflowProvider",
                    event: "workflow_step",
                    payload: {
                        workflowId: payload.workflowId,
                        step,
                        stepIndex: index,
                        totalSteps: steps.length,
                    },
                    status: "ok",
                    correlationId,
                }));
                if (steps.length > 2) {
                    await sleep(40);
                }
            }
            const response = { runId: crypto.randomUUID() };
            onLog(createLogEvent({
                direction: "in",
                source: "workflowProvider",
                event: "workflow_execute_response",
                payload: response,
                status: "ok",
                correlationId,
            }));
            return response;
        },
    };
};
