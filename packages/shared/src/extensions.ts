export const EXTENSION_CONTRACT_VERSION = "1.0.0";
export const EXTENSION_CONTRACT_MINIMUM_SUPPORTED_VERSION = "1.0.0";
export const EXTENSION_CONTRACT_DEPRECATION_WINDOW_DAYS = 90;

export interface ExtensionContractsResponse {
  extensionContractVersion: string;
  minimumSupportedVersion: string;
  deprecationWindowDays: number;
  changelogPath: string;
  upgradeGuidePath: string;
}
