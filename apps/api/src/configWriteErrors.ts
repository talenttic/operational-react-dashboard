import type { Response } from "express";
import { sendError } from "./httpErrors";

export const sendConfigWritesDisabledError = (res: Response): void => {
  sendError(res, 403, "config_writes_disabled", "Config writes are disabled");
};
