import { asRecord, asString, asStringArray } from "./campaignPipelinesPrimitives";

type CampaignTier = "bronze" | "silver" | "gold" | "platinum" | "diamond";
type SignalType = "label" | "checklist" | "custom_field" | "comment_command";
type SignalEvaluationDecision = "proceed" | "pause" | "ignore";
type FormatClass = "print" | "social" | "video" | "layout_package" | "email" | "generic";

type SignalDecisionRule = {
  approvalOutcome: SignalEvaluationDecision;
  noSignalOutcome: SignalEvaluationDecision;
  rejectionOutcome: SignalEvaluationDecision;
  ambiguousOutcome: SignalEvaluationDecision;
  unsupportedSignalOutcome: SignalEvaluationDecision;
  escalationTarget: string;
};

export type CampaignPipelineProfileConfig = {
  triggerPolicy: {
    acceptedSignals: SignalType[];
    approvalIndicators: string[];
    rejectionIndicators: string[];
    validationMode: "ai_validated";
    onConflict: "pause_and_request_clarification";
    decisionTree: {
      formatClassPatterns: Record<FormatClass, string[]>;
      rulesByFormatClass: Record<FormatClass, SignalDecisionRule>;
    };
  };
  tierDefaults: Record<CampaignTier, string[]>;
  qa: {
    sampleRateByTier: Record<CampaignTier, number>;
  };
  amends: {
    maxRoundsByTier: Record<CampaignTier, number>;
    manualTriggerEnabled: boolean;
  };
  escalation: {
    targetMode: "user_or_role_tag";
  };
  distribution: {
    cantoFolderPattern: string;
  };
};

const campaignTiers: CampaignTier[] = ["bronze", "silver", "gold", "platinum", "diamond"];
const formatClasses: FormatClass[] = ["print", "social", "video", "layout_package", "email", "generic"];

const normalizeDecisionOutcome = (
  value: unknown,
  fallback: SignalEvaluationDecision,
): SignalEvaluationDecision => {
  const raw = asString(value)?.toLowerCase();
  return raw === "proceed" || raw === "pause" || raw === "ignore" ? raw : fallback;
};

const cloneSignalDecisionRule = (rule: SignalDecisionRule): SignalDecisionRule => ({
  approvalOutcome: rule.approvalOutcome,
  noSignalOutcome: rule.noSignalOutcome,
  rejectionOutcome: rule.rejectionOutcome,
  ambiguousOutcome: rule.ambiguousOutcome,
  unsupportedSignalOutcome: rule.unsupportedSignalOutcome,
  escalationTarget: rule.escalationTarget,
});

export const parseCampaignPipelineProfileConfig = (
  value: unknown,
  defaultProfileConfig: CampaignPipelineProfileConfig,
  normalizeSignalType: (value: unknown) => SignalType | null,
): CampaignPipelineProfileConfig => {
  const config = asRecord(value) ?? {};
  const triggerPolicy = asRecord(config.triggerPolicy) ?? {};
  const qa = asRecord(config.qa) ?? {};
  const sampleRateByTierRaw = asRecord(qa.sampleRateByTier) ?? {};
  const amends = asRecord(config.amends) ?? {};
  const maxRoundsByTierRaw = asRecord(amends.maxRoundsByTier) ?? {};
  const escalation = asRecord(config.escalation) ?? {};
  const distribution = asRecord(config.distribution) ?? {};
  const tierDefaultsRaw = asRecord(config.tierDefaults) ?? {};
  const decisionTreeRaw = asRecord(triggerPolicy.decisionTree) ?? {};
  const formatClassPatternsRaw = asRecord(decisionTreeRaw.formatClassPatterns) ?? {};
  const rulesByFormatClassRaw = asRecord(decisionTreeRaw.rulesByFormatClass) ?? {};

  const acceptedSignals = asStringArray(triggerPolicy.acceptedSignals)
    .map((item) => normalizeSignalType(item))
    .filter((item): item is SignalType => Boolean(item));

  const tierDefaults: Record<CampaignTier, string[]> = {
    bronze: asStringArray(tierDefaultsRaw.bronze),
    silver: asStringArray(tierDefaultsRaw.silver),
    gold: asStringArray(tierDefaultsRaw.gold),
    platinum: asStringArray(tierDefaultsRaw.platinum),
    diamond: asStringArray(tierDefaultsRaw.diamond),
  };

  const sampleRateByTier: Record<CampaignTier, number> = {
    bronze:
      typeof sampleRateByTierRaw.bronze === "number" ? Number(sampleRateByTierRaw.bronze) : defaultProfileConfig.qa.sampleRateByTier.bronze,
    silver:
      typeof sampleRateByTierRaw.silver === "number" ? Number(sampleRateByTierRaw.silver) : defaultProfileConfig.qa.sampleRateByTier.silver,
    gold: typeof sampleRateByTierRaw.gold === "number" ? Number(sampleRateByTierRaw.gold) : defaultProfileConfig.qa.sampleRateByTier.gold,
    platinum:
      typeof sampleRateByTierRaw.platinum === "number"
        ? Number(sampleRateByTierRaw.platinum)
        : defaultProfileConfig.qa.sampleRateByTier.platinum,
    diamond:
      typeof sampleRateByTierRaw.diamond === "number"
        ? Number(sampleRateByTierRaw.diamond)
        : defaultProfileConfig.qa.sampleRateByTier.diamond,
  };

  const maxRoundsByTier: Record<CampaignTier, number> = {
    bronze:
      typeof maxRoundsByTierRaw.bronze === "number" ? Math.floor(Number(maxRoundsByTierRaw.bronze)) : defaultProfileConfig.amends.maxRoundsByTier.bronze,
    silver:
      typeof maxRoundsByTierRaw.silver === "number" ? Math.floor(Number(maxRoundsByTierRaw.silver)) : defaultProfileConfig.amends.maxRoundsByTier.silver,
    gold:
      typeof maxRoundsByTierRaw.gold === "number" ? Math.floor(Number(maxRoundsByTierRaw.gold)) : defaultProfileConfig.amends.maxRoundsByTier.gold,
    platinum:
      typeof maxRoundsByTierRaw.platinum === "number"
        ? Math.floor(Number(maxRoundsByTierRaw.platinum))
        : defaultProfileConfig.amends.maxRoundsByTier.platinum,
    diamond:
      typeof maxRoundsByTierRaw.diamond === "number"
        ? Math.floor(Number(maxRoundsByTierRaw.diamond))
        : defaultProfileConfig.amends.maxRoundsByTier.diamond,
  };

  const formatClassPatterns: Record<FormatClass, string[]> = {
    print: asStringArray(formatClassPatternsRaw.print),
    social: asStringArray(formatClassPatternsRaw.social),
    video: asStringArray(formatClassPatternsRaw.video),
    layout_package: asStringArray(formatClassPatternsRaw.layout_package),
    email: asStringArray(formatClassPatternsRaw.email),
    generic: asStringArray(formatClassPatternsRaw.generic),
  };

  const rulesByFormatClass: Record<FormatClass, SignalDecisionRule> = {
    print: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.print),
    social: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.social),
    video: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.video),
    layout_package: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.layout_package),
    email: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.email),
    generic: cloneSignalDecisionRule(defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass.generic),
  };

  for (const formatClass of formatClasses) {
    const rawRule = asRecord(rulesByFormatClassRaw[formatClass]) ?? {};
    const fallbackRule = defaultProfileConfig.triggerPolicy.decisionTree.rulesByFormatClass[formatClass];
    rulesByFormatClass[formatClass] = {
      approvalOutcome: normalizeDecisionOutcome(rawRule.approvalOutcome, fallbackRule.approvalOutcome),
      noSignalOutcome: normalizeDecisionOutcome(rawRule.noSignalOutcome, fallbackRule.noSignalOutcome),
      rejectionOutcome: normalizeDecisionOutcome(rawRule.rejectionOutcome, fallbackRule.rejectionOutcome),
      ambiguousOutcome: normalizeDecisionOutcome(rawRule.ambiguousOutcome, fallbackRule.ambiguousOutcome),
      unsupportedSignalOutcome: normalizeDecisionOutcome(rawRule.unsupportedSignalOutcome, fallbackRule.unsupportedSignalOutcome),
      escalationTarget: asString(rawRule.escalationTarget) ?? fallbackRule.escalationTarget,
    };
  }

  return {
    triggerPolicy: {
      acceptedSignals: acceptedSignals.length > 0 ? acceptedSignals : defaultProfileConfig.triggerPolicy.acceptedSignals,
      approvalIndicators:
        asStringArray(triggerPolicy.approvalIndicators).length > 0
          ? asStringArray(triggerPolicy.approvalIndicators)
          : defaultProfileConfig.triggerPolicy.approvalIndicators,
      rejectionIndicators:
        asStringArray(triggerPolicy.rejectionIndicators).length > 0
          ? asStringArray(triggerPolicy.rejectionIndicators)
          : defaultProfileConfig.triggerPolicy.rejectionIndicators,
      validationMode: "ai_validated",
      onConflict: "pause_and_request_clarification",
      decisionTree: {
        formatClassPatterns: {
          print:
            formatClassPatterns.print.length > 0
              ? formatClassPatterns.print
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.print],
          social:
            formatClassPatterns.social.length > 0
              ? formatClassPatterns.social
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.social],
          video:
            formatClassPatterns.video.length > 0
              ? formatClassPatterns.video
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.video],
          layout_package:
            formatClassPatterns.layout_package.length > 0
              ? formatClassPatterns.layout_package
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.layout_package],
          email:
            formatClassPatterns.email.length > 0
              ? formatClassPatterns.email
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.email],
          generic:
            formatClassPatterns.generic.length > 0
              ? formatClassPatterns.generic
              : [...defaultProfileConfig.triggerPolicy.decisionTree.formatClassPatterns.generic],
        },
        rulesByFormatClass,
      },
    },
    tierDefaults: {
      bronze: tierDefaults.bronze.length > 0 ? tierDefaults.bronze : [...defaultProfileConfig.tierDefaults.bronze],
      silver: tierDefaults.silver.length > 0 ? tierDefaults.silver : [...defaultProfileConfig.tierDefaults.silver],
      gold: tierDefaults.gold.length > 0 ? tierDefaults.gold : [...defaultProfileConfig.tierDefaults.gold],
      platinum: tierDefaults.platinum.length > 0 ? tierDefaults.platinum : [...defaultProfileConfig.tierDefaults.platinum],
      diamond: tierDefaults.diamond.length > 0 ? tierDefaults.diamond : [...defaultProfileConfig.tierDefaults.diamond],
    },
    qa: {
      sampleRateByTier,
    },
    amends: {
      maxRoundsByTier,
      manualTriggerEnabled:
        typeof amends.manualTriggerEnabled === "boolean"
          ? amends.manualTriggerEnabled
          : defaultProfileConfig.amends.manualTriggerEnabled,
    },
    escalation: {
      targetMode: asString(escalation.targetMode) === "user_or_role_tag" ? "user_or_role_tag" : "user_or_role_tag",
    },
    distribution: {
      cantoFolderPattern: asString(distribution.cantoFolderPattern) ?? defaultProfileConfig.distribution.cantoFolderPattern,
    },
  };
};

export const validateCampaignPipelineProfileConfig = (config: CampaignPipelineProfileConfig): string[] => {
  const errors: string[] = [];

  if (config.triggerPolicy.acceptedSignals.length === 0) {
    errors.push("triggerPolicy.acceptedSignals must include at least one supported signal type");
  }
  if (config.triggerPolicy.approvalIndicators.length === 0) {
    errors.push("triggerPolicy.approvalIndicators must include at least one value");
  }
  if (config.triggerPolicy.rejectionIndicators.length === 0) {
    errors.push("triggerPolicy.rejectionIndicators must include at least one value");
  }
  for (const formatClass of formatClasses) {
    const patterns = config.triggerPolicy.decisionTree.formatClassPatterns[formatClass];
    if (!Array.isArray(patterns) || patterns.length === 0) {
      errors.push(`triggerPolicy.decisionTree.formatClassPatterns.${formatClass} must include at least one pattern`);
    }
    const rule = config.triggerPolicy.decisionTree.rulesByFormatClass[formatClass];
    if (!rule.escalationTarget.trim()) {
      errors.push(`triggerPolicy.decisionTree.rulesByFormatClass.${formatClass}.escalationTarget is required`);
    }
  }

  for (const tier of campaignTiers) {
    if (!Array.isArray(config.tierDefaults[tier]) || config.tierDefaults[tier].length === 0) {
      errors.push(`tierDefaults.${tier} must include at least one format`);
    }

    const sampleRate = config.qa.sampleRateByTier[tier];
    if (!Number.isFinite(sampleRate) || sampleRate < 0 || sampleRate > 1) {
      errors.push(`qa.sampleRateByTier.${tier} must be between 0 and 1`);
    }

    const maxRounds = config.amends.maxRoundsByTier[tier];
    if (!Number.isInteger(maxRounds) || maxRounds < 0 || maxRounds > 10) {
      errors.push(`amends.maxRoundsByTier.${tier} must be an integer between 0 and 10`);
    }
  }

  if (!config.distribution.cantoFolderPattern.trim()) {
    errors.push("distribution.cantoFolderPattern is required");
  }

  return errors;
};
