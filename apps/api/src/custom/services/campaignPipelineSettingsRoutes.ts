import type { Router } from "express";
import type { ApiPluginContext } from "../../plugins/types";
import { asString } from "./campaignPipelinesPrimitives";
import type { CampaignContractRefs } from "./campaignPipelineContracts";

type SettingsRoutesStore = {
  getProfileSettings: (profileId: string) => Record<string, unknown> | null;
  validateSettingsConfig: (input: unknown) => { config: Record<string, unknown>; errors: string[] };
  updateProfileSettings: (input: {
    profileId: string;
    config: unknown;
  }) => { config: Record<string, unknown>; errors: string[] } | null;
  listProfiles: () => unknown[];
};

export const registerCampaignPipelineSettingsRoutes = (input: {
  router: Router;
  context: ApiPluginContext;
  store: SettingsRoutesStore;
  campaignContractRefs: CampaignContractRefs;
}): void => {
  const { router, context, store, campaignContractRefs } = input;

  router.get("/settings", context.guards.permission("campaign:list"), (req, res) => {
    const profileId = asString(req.query.profileId) ?? "arc_default";
    const settings = store.getProfileSettings(profileId);
    if (!settings) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    res.json({
      ok: true,
      data: settings,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.post("/settings/validate", context.guards.permission("campaign:update"), (req, res) => {
    const result = store.validateSettingsConfig(req.body?.config ?? req.body ?? {});
    if (result.errors.length > 0) {
      res.status(400).json({ ok: false, error: "settings_validation_failed", errors: result.errors, data: result.config });
      return;
    }
    res.json({
      ok: true,
      data: result.config,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.put("/settings", context.guards.permission("campaign:update"), (req, res) => {
    const profileId = asString(req.body?.profileId) ?? "arc_default";
    const updated = store.updateProfileSettings({
      profileId,
      config: req.body?.config ?? req.body ?? {},
    });
    if (!updated) {
      res.status(404).json({ ok: false, error: "profile_not_found", message: "Campaign profile not found" });
      return;
    }
    if (updated.errors.length > 0) {
      res.status(400).json({
        ok: false,
        error: "settings_validation_failed",
        errors: updated.errors,
        data: updated.config,
      });
      return;
    }
    res.json({
      ok: true,
      data: updated,
      contract: {
        settingsSchema: campaignContractRefs.settingsSchema,
      },
    });
  });

  router.get("/profiles", context.guards.permission("campaign:list"), (_req, res) => {
    res.json({ ok: true, data: store.listProfiles() });
  });
};
