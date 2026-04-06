import type { CampaignSignalEvaluationDecision, CampaignSignalReasonCode } from "./campaignPipelineSignalEffects";

type CampaignSignalRule<TFormatClass extends string> = {
  approvalOutcome: CampaignSignalEvaluationDecision;
  noSignalOutcome: CampaignSignalEvaluationDecision;
  rejectionOutcome: CampaignSignalEvaluationDecision;
  ambiguousOutcome: CampaignSignalEvaluationDecision;
  unsupportedSignalOutcome: CampaignSignalEvaluationDecision;
  escalationTarget: string;
} & { __formatClass?: TFormatClass };

type CampaignSignalConfig<TFormatClass extends string, TSignalType extends string> = {
  triggerPolicy: {
    acceptedSignals: TSignalType[];
    approvalIndicators: string[];
    rejectionIndicators: string[];
    decisionTree: {
      formatClassPatterns: Record<TFormatClass, string[]>;
      rulesByFormatClass: Record<TFormatClass, CampaignSignalRule<TFormatClass>>;
    };
  };
};

type CampaignSignalInput = { type: string; key: string; value: string };

export type CampaignSignalEvaluationResult<TFormatClass extends string> = {
  decision: CampaignSignalEvaluationDecision;
  reasonCode: CampaignSignalReasonCode;
  matchedApprovalSignals: CampaignSignalInput[];
  matchedRejectionSignals: CampaignSignalInput[];
  unsupportedSignals: CampaignSignalInput[];
  escalationTarget: string | null;
  diagnostics: {
    scenario: "approval" | "no_signal" | "unsupported_signal" | "rejection" | "ambiguous";
    formatClasses: TFormatClass[];
    appliedRules: Array<{ formatClass: TFormatClass; decision: CampaignSignalEvaluationDecision; escalationTarget: string }>;
    ruleConflict: boolean;
    recommendation: string;
  };
  nextStage: "stage_b_review" | "stage_c_ready";
};

export const evaluateCampaignPipelineSignals = <TFormatClass extends string, TSignalType extends string>(input: {
  briefId: string;
  signals: CampaignSignalInput[];
  deps: {
    getBrief: (briefId: string) => {
      id: string;
      profileId: string;
      status: string;
      parsed: {
        requiredFormats: string[];
      };
    } | null;
    getProfileConfig: (profileId: string) => CampaignSignalConfig<TFormatClass, TSignalType> | null;
    defaultConfig: CampaignSignalConfig<TFormatClass, TSignalType>;
    normalizeSignalType: (value: unknown) => TSignalType | null;
    resolveFormatClass: (formatKey: string, patterns: Record<TFormatClass, string[]>) => TFormatClass;
    resolveNextStage: (decision: CampaignSignalEvaluationDecision) => "stage_b_review" | "stage_c_ready";
    buildRecommendation: (input: { decision: CampaignSignalEvaluationDecision; ruleConflict: boolean }) => string;
    buildTrelloMessage: (input: { decision: CampaignSignalEvaluationDecision; reasonCode: CampaignSignalReasonCode }) => string;
    markBriefConceptApproved: (briefId: string) => void;
    recordEvaluated: (input: {
      briefId: string;
      decision: CampaignSignalEvaluationDecision;
      reasonCode: CampaignSignalReasonCode;
      matchedApprovalSignals: CampaignSignalInput[];
      matchedRejectionSignals: CampaignSignalInput[];
      unsupportedSignals: CampaignSignalInput[];
      escalationTarget: string | null;
      diagnostics: {
        scenario: "approval" | "no_signal" | "unsupported_signal" | "rejection" | "ambiguous";
        formatClasses: TFormatClass[];
        appliedRules: Array<{ formatClass: TFormatClass; decision: CampaignSignalEvaluationDecision; escalationTarget: string }>;
        ruleConflict: boolean;
        recommendation: string;
      };
    }) => void;
    queueSignalUpdate: (input: {
      briefId: string;
      message: string;
      decision: CampaignSignalEvaluationDecision;
      reasonCode: CampaignSignalReasonCode;
      escalationTarget: string | null;
      nextStage: "stage_b_review" | "stage_c_ready";
    }) => void;
  };
}): CampaignSignalEvaluationResult<TFormatClass> => {
  const brief = input.deps.getBrief(input.briefId);
  if (!brief) {
    return {
      decision: "pause",
      reasonCode: "brief_not_found",
      matchedApprovalSignals: [],
      matchedRejectionSignals: [],
      unsupportedSignals: [],
      escalationTarget: "role:campaign_pm",
      diagnostics: {
        scenario: "no_signal",
        formatClasses: ["generic" as TFormatClass],
        appliedRules: [],
        ruleConflict: false,
        recommendation: "Create or sync the brief before signal evaluation.",
      },
      nextStage: "stage_b_review",
    };
  }

  if (brief.status !== "validated" && brief.status !== "concept_approved") {
    return {
      decision: "pause",
      reasonCode: "brief_not_validated",
      matchedApprovalSignals: [],
      matchedRejectionSignals: [],
      unsupportedSignals: [],
      escalationTarget: "role:campaign_pm",
      diagnostics: {
        scenario: "no_signal",
        formatClasses: ["generic" as TFormatClass],
        appliedRules: [],
        ruleConflict: false,
        recommendation: "Complete Stage A/B validation before evaluating approval signals.",
      },
      nextStage: "stage_b_review",
    };
  }

  const config = input.deps.getProfileConfig(brief.profileId) ?? input.deps.defaultConfig;
  const acceptedTypes = new Set(config.triggerPolicy.acceptedSignals);
  const approvalIndicators = config.triggerPolicy.approvalIndicators.map((item) => item.toLowerCase());
  const rejectionIndicators = config.triggerPolicy.rejectionIndicators.map((item) => item.toLowerCase());

  const matchedApprovalSignals: CampaignSignalInput[] = [];
  const matchedRejectionSignals: CampaignSignalInput[] = [];
  const unsupportedSignals: CampaignSignalInput[] = [];

  for (const signal of input.signals) {
    const normalizedType = input.deps.normalizeSignalType(signal.type);
    const normalizedSignal = {
      type: String(signal.type ?? "").trim().toLowerCase(),
      key: String(signal.key ?? "").trim(),
      value: String(signal.value ?? "").trim(),
    };

    if (!normalizedType || !acceptedTypes.has(normalizedType)) {
      unsupportedSignals.push(normalizedSignal);
      continue;
    }

    const fingerprint = `${normalizedSignal.key} ${normalizedSignal.value}`.toLowerCase();
    if (approvalIndicators.some((indicator) => fingerprint.includes(indicator))) {
      matchedApprovalSignals.push(normalizedSignal);
    }
    if (rejectionIndicators.some((indicator) => fingerprint.includes(indicator))) {
      matchedRejectionSignals.push(normalizedSignal);
    }
  }

  const parsedFormats = brief.parsed.requiredFormats;
  const detectedFormatClasses = Array.from(
    new Set(
      (parsedFormats.length > 0 ? parsedFormats : ["generic"]).map((formatKey) =>
        input.deps.resolveFormatClass(formatKey, config.triggerPolicy.decisionTree.formatClassPatterns),
      ),
    ),
  );

  const scenario: "approval" | "no_signal" | "unsupported_signal" | "rejection" | "ambiguous" =
    matchedApprovalSignals.length > 0 && matchedRejectionSignals.length > 0
      ? "ambiguous"
      : matchedRejectionSignals.length > 0
        ? "rejection"
        : matchedApprovalSignals.length > 0
          ? "approval"
          : unsupportedSignals.length > 0
            ? "unsupported_signal"
            : "no_signal";

  const appliedRules = detectedFormatClasses.map((formatClass) => {
    const rule = config.triggerPolicy.decisionTree.rulesByFormatClass[formatClass];
    const decision =
      scenario === "approval"
        ? rule.approvalOutcome
        : scenario === "rejection"
          ? rule.rejectionOutcome
          : scenario === "ambiguous"
            ? rule.ambiguousOutcome
            : scenario === "unsupported_signal"
              ? rule.unsupportedSignalOutcome
              : rule.noSignalOutcome;
    return {
      formatClass,
      decision,
      escalationTarget: rule.escalationTarget,
    };
  });
  const outcomeSet = new Set(appliedRules.map((rule) => rule.decision));
  const escalationTargetSet = new Set(appliedRules.map((rule) => rule.escalationTarget));
  const ruleConflict = outcomeSet.size > 1;

  let decision: CampaignSignalEvaluationDecision;
  let reasonCode: CampaignSignalReasonCode;
  if (ruleConflict) {
    decision = "pause";
    reasonCode = "rule_conflict";
  } else {
    decision = appliedRules[0]?.decision ?? "ignore";
    reasonCode =
      scenario === "approval"
        ? "approval_signal_valid"
        : scenario === "unsupported_signal"
          ? "unsupported_signal_type"
          : scenario === "rejection" || scenario === "ambiguous"
            ? "conflicting_signals"
            : "no_approval_signal";
  }

  const escalationTarget = decision === "pause" ? (escalationTargetSet.values().next().value ?? "role:campaign_pm") : null;
  const nextStage = input.deps.resolveNextStage(decision);
  const recommendation = input.deps.buildRecommendation({ decision, ruleConflict });

  if (decision === "proceed") {
    input.deps.markBriefConceptApproved(brief.id);
  }

  const diagnostics = {
    scenario,
    formatClasses: detectedFormatClasses,
    appliedRules,
    ruleConflict,
    recommendation,
  };

  input.deps.recordEvaluated({
    briefId: brief.id,
    decision,
    reasonCode,
    matchedApprovalSignals,
    matchedRejectionSignals,
    unsupportedSignals,
    escalationTarget,
    diagnostics,
  });
  input.deps.queueSignalUpdate({
    briefId: brief.id,
    message: input.deps.buildTrelloMessage({ decision, reasonCode }),
    decision,
    reasonCode,
    escalationTarget,
    nextStage,
  });

  return {
    decision,
    reasonCode,
    matchedApprovalSignals,
    matchedRejectionSignals,
    unsupportedSignals,
    escalationTarget,
    diagnostics,
    nextStage,
  };
};
