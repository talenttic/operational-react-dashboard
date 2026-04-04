import type { Response } from "express";

export interface ExtensionsContractsPayload {
  extensionContractVersion: string;
  minimumSupportedVersion: string;
  deprecationWindowDays: number;
  changelogPath: string;
  upgradeGuidePath: string;
}

export const buildExtensionsContractsPayload = (input: {
  extensionContractVersion: string;
  minimumSupportedVersion: string;
  deprecationWindowDays: number;
}): ExtensionsContractsPayload => {
  return {
    extensionContractVersion: input.extensionContractVersion,
    minimumSupportedVersion: input.minimumSupportedVersion,
    deprecationWindowDays: input.deprecationWindowDays,
    changelogPath: "CHANGELOG.md",
    upgradeGuidePath: "docs/upgrade-notes.md",
  };
};

export const handleExtensionsContractsRead = (input: {
  res: Pick<Response, "json">;
  extensionContractVersion: string;
  minimumSupportedVersion: string;
  deprecationWindowDays: number;
}): void => {
  input.res.json(
    buildExtensionsContractsPayload({
      extensionContractVersion: input.extensionContractVersion,
      minimumSupportedVersion: input.minimumSupportedVersion,
      deprecationWindowDays: input.deprecationWindowDays,
    }),
  );
};
