import type { ApiPluginDefinition } from "../../plugins/types";
import { automationsApiPlugin } from "./automations";
import { incidentCenterApiPlugin } from "./incident-center";
import { approvalsPluginApiPlugin } from "./approvals-plugin";
import { webhooksApiPlugin } from "./webhooks";
import { notificationsApiPlugin } from "./notifications";
import { retentionApiPlugin } from "./retention";
import { incidentManagementApiPlugin } from "./incidentManagement";
import { approvalWorkflowsApiPlugin } from "./approvalWorkflows";
import { policyEngineApiPlugin } from "./policyEngine";
import { queueOpsApiPlugin } from "./queueOps";
import { integrationHubApiPlugin } from "./integrationHub";
import { aiWorkflowsApiPlugin } from "./aiWorkflows";
import { credentialsHealthApiPlugin } from "./credentialsHealth";
import { complianceCenterApiPlugin } from "./complianceCenter";
import { changeManagementApiPlugin } from "./changeManagement";
import { cronjobsApiPlugin } from "./cronjobs";
import { tenancyApiPlugin } from "./tenancy";
import { qaRunnerApiPlugin } from "./qaRunner";
import { ragApiPlugin } from "./rag";
import { campaignPipelinesApiPlugin } from "./campaignPipelines";
import { capabilitiesRegistryApiPlugin } from "./capabilitiesRegistry";
import { databaseExplorerApiPlugin } from "./databaseExplorer";
import { apiGatewayManagerApiPlugin } from "./apiGatewayManager";
import { workflowInteropApiPlugin } from "./workflowInterop";
import { discoveryStudioApiPlugin } from "./discoveryStudio";
import { emailProviderApiPlugin } from "./emailProvider";
import { pdfGeneratorApiPlugin } from "./pdfGenerator";

const asBoolean = (value: string | undefined, fallback: boolean): boolean => {
  if (value === undefined) {
    return fallback;
  }
  const normalized = value.trim().toLowerCase();
  return normalized === "1" || normalized === "true" || normalized === "yes";
};

const databaseExplorerEnabled = asBoolean(process.env.ENABLE_PLUGIN_DATABASE_EXPLORER, true);
const apiGatewayManagerEnabled = asBoolean(process.env.ENABLE_PLUGIN_API_GATEWAY_MANAGER, true);
const workflowInteropEnabled = asBoolean(process.env.ENABLE_PLUGIN_WORKFLOW_INTEROP, true);
const discoveryStudioEnabled = asBoolean(process.env.ENABLE_PLUGIN_DISCOVERY_STUDIO, true);
const emailProviderEnabled = asBoolean(process.env.ENABLE_PLUGIN_EMAIL_PROVIDER, true);
const pdfGeneratorEnabled = asBoolean(process.env.ENABLE_PLUGIN_PDF_GENERATOR, true);

// Project-owned API plugins belong in this file so core updates can be pulled safely.
export const customApiPlugins: ApiPluginDefinition[] = [
  automationsApiPlugin,
  incidentCenterApiPlugin,
  approvalsPluginApiPlugin,
  webhooksApiPlugin,
  notificationsApiPlugin,
  retentionApiPlugin,
  incidentManagementApiPlugin,
  approvalWorkflowsApiPlugin,
  policyEngineApiPlugin,
  queueOpsApiPlugin,
  integrationHubApiPlugin,
  aiWorkflowsApiPlugin,
  credentialsHealthApiPlugin,
  complianceCenterApiPlugin,
  changeManagementApiPlugin,
  tenancyApiPlugin,
  cronjobsApiPlugin,
  ragApiPlugin,
  campaignPipelinesApiPlugin,
  ...(pdfGeneratorEnabled ? [pdfGeneratorApiPlugin] : []),
  capabilitiesRegistryApiPlugin,
  qaRunnerApiPlugin,
  ...(databaseExplorerEnabled ? [databaseExplorerApiPlugin] : []),
  ...(apiGatewayManagerEnabled ? [apiGatewayManagerApiPlugin] : []),
  ...(workflowInteropEnabled ? [workflowInteropApiPlugin] : []),
  ...(discoveryStudioEnabled ? [discoveryStudioApiPlugin] : []),
  ...(emailProviderEnabled ? [emailProviderApiPlugin] : []),
];
