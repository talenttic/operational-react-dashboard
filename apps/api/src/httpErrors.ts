import type { Response } from "express";

export interface ApiErrorInfo {
  code: string;
  message: string;
  details?: unknown;
}

export const buildErrorInfo = (
  code: string,
  message: string,
  details?: unknown,
): ApiErrorInfo => ({
  code,
  message,
  ...(details === undefined ? {} : { details }),
});

export const sendError = (
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
) => {
  res.status(status).json({
    ok: false,
    error: message,
    errorInfo: buildErrorInfo(code, message, details),
  });
};
