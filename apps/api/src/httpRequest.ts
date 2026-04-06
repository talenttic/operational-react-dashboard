import type { Request } from "express";

type SourceIpRequest = {
  header: (name: string) => string | string[] | undefined;
  ip?: string;
};

export const getSourceIp = (request: SourceIpRequest | Pick<Request, "header" | "ip">): string => {
  const forwardedHeader = request.header("x-forwarded-for");
  const forwarded = Array.isArray(forwardedHeader) ? forwardedHeader[0] : forwardedHeader;
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() ?? "";
  }
  return request.ip ?? "";
};
