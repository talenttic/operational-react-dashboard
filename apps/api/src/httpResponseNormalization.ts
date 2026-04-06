import { buildErrorInfo } from "./httpErrors";

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const normalizeApiJsonBody = (body: unknown): unknown => {
  if (!isRecord(body)) {
    return body;
  }

  if ("ok" in body) {
    return body;
  }

  if (typeof body.error === "string") {
    const errorInfo =
      isRecord(body.errorInfo) &&
      typeof body.errorInfo.code === "string" &&
      typeof body.errorInfo.message === "string"
        ? body.errorInfo
        : buildErrorInfo("api_error", body.error);
    return {
      ok: false,
      ...body,
      errorInfo,
    };
  }

  return {
    ok: true,
    ...body,
  };
};
