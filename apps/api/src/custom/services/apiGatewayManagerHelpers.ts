import { createHash } from "node:crypto";

type GatewayProvider = "azure-apim" | "kong" | "apigee" | "aws-api-gateway";

type GatewayProfile = {
  id: string;
  name: string;
  provider: GatewayProvider;
  baseUrl: string;
  authType: "bearer" | "api_key" | "none";
  status: "untested" | "healthy" | "failing";
  lastTestedAt: string | null;
  lastTestMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

type GatewayApiLifecycle = "draft" | "published" | "retired";

type GatewayApiRecord = {
  id: string;
  providerProfileId: string;
  name: string;
  path: string;
  version: string;
  lifecycle: GatewayApiLifecycle;
  openapiTitle: string | null;
  openapiVersion: string | null;
  createdAt: string;
  updatedAt: string;
};

type ApiListSortKey = "name" | "createdAt" | "updatedAt";

type GatewayProviderCapabilities = {
  provider: GatewayProvider;
  maturity: "ga" | "beta";
  supports: {
    gateways: boolean;
    apis: boolean;
    operations: boolean;
    policies: boolean;
    publish: boolean;
    subscriptions: boolean;
    routeTest: boolean;
    productPlans: boolean;
    deployments: boolean;
  };
};

type CanonicalApi = GatewayApiRecord & {
  providerNativeId: string;
  metadata?: {
    revision?: string | null;
    versionSet?: string | null;
    productPlanIds?: string[];
  };
};

type CanonicalOperation = {
  id: string;
  apiId: string;
  path: string;
  methods: string[];
  providerNativeId: string;
};

const asProvider = (value: unknown): GatewayProvider | null => {
  if (value === "azure-apim" || value === "kong" || value === "apigee" || value === "aws-api-gateway") {
    return value;
  }
  return null;
};

const asAuthType = (value: unknown): "bearer" | "api_key" | "none" | null => {
  if (value === "bearer" || value === "api_key" || value === "none") {
    return value;
  }
  return null;
};

const asLifecycle = (value: unknown): GatewayApiLifecycle | null => {
  if (value === "draft" || value === "published" || value === "retired") {
    return value;
  }
  return null;
};

const asNonEmpty = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const asSortKey = (value: unknown): ApiListSortKey => {
  if (value === "name" || value === "createdAt" || value === "updatedAt") {
    return value;
  }
  return "updatedAt";
};

const PROVIDER_CAPABILITIES: Record<GatewayProvider, GatewayProviderCapabilities> = {
  "azure-apim": {
    provider: "azure-apim",
    maturity: "ga",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: true,
      deployments: true,
    },
  },
  kong: {
    provider: "kong",
    maturity: "beta",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: false,
      deployments: false,
    },
  },
  apigee: {
    provider: "apigee",
    maturity: "beta",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: true,
      deployments: true,
    },
  },
  "aws-api-gateway": {
    provider: "aws-api-gateway",
    maturity: "beta",
    supports: {
      gateways: true,
      apis: true,
      operations: true,
      policies: true,
      publish: true,
      subscriptions: true,
      routeTest: true,
      productPlans: false,
      deployments: true,
    },
  },
};

const withCapabilities = (
  profile: GatewayProfile,
): GatewayProfile & { capabilities: GatewayProviderCapabilities } => ({
  ...profile,
  capabilities: PROVIDER_CAPABILITIES[profile.provider],
});

const normalizeProviderError = (error: unknown): string => {
  const message = (error instanceof Error ? error.message : String(error)).toLowerCase();
  if (message.includes("timeout") || message.includes("abort")) {
    return "provider_timeout";
  }
  if (message.includes("rate") && message.includes("limit")) {
    return "provider_rate_limited";
  }
  if (message.includes("unauthorized") || message.includes("forbidden")) {
    return "provider_auth_failed";
  }
  if (message.includes("invalid") && message.includes("payload")) {
    return "provider_payload_invalid";
  }
  return "provider_unavailable";
};

const toCanonicalApi = (api: GatewayApiRecord): CanonicalApi => ({
  ...api,
  providerNativeId: api.id,
  metadata: {
    revision: api.version,
    versionSet: null,
    productPlanIds: [],
  },
});

const toCanonicalOperation = (
  apiId: string,
  operation: { path: string; methods: string[] },
): CanonicalOperation => ({
  id: `op_${createHash("sha256").update(`${apiId}:${operation.path}:${operation.methods.join(",")}`).digest("hex").slice(0, 12)}`,
  apiId,
  path: operation.path,
  methods: operation.methods,
  providerNativeId: `${operation.path}:${operation.methods.join(",")}`,
});

export type {
  ApiListSortKey,
  CanonicalApi,
  CanonicalOperation,
  GatewayApiLifecycle,
  GatewayApiRecord,
  GatewayProfile,
  GatewayProvider,
  GatewayProviderCapabilities,
};

export {
  asAuthType,
  asLifecycle,
  asNonEmpty,
  asProvider,
  asSortKey,
  normalizeProviderError,
  PROVIDER_CAPABILITIES,
  toCanonicalApi,
  toCanonicalOperation,
  withCapabilities,
};
