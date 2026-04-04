import type { AppUser } from "@shared";
import type { AppLogSavedView } from "./appLogs";
import type { Response } from "express";
import { normalizeSavedViewFilters } from "./appLogSavedViews";
import { readParam } from "./httpParams";

const sendUnauthorized = (
  sendError: (status: number, code: string, message: string) => void,
): void => {
  sendError(401, "auth_unauthorized", "Unauthorized");
};

export const handleSavedViewsList = (input: {
  res: Pick<Response, "json">;
  user: AppUser | undefined;
  listSavedViews: (ownerUserId: string) => AppLogSavedView[];
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  if (!input.user) {
    sendUnauthorized(input.sendError);
    return;
  }

  input.res.json({
    data: input.listSavedViews(input.user.id),
  });
};

export const handleSavedViewsCreate = (input: {
  res: Pick<Response, "status" | "json">;
  user: AppUser | undefined;
  body: unknown;
  createSavedView: (args: {
    ownerUserId: string;
    name: string;
    filters: Record<string, string>;
  }) => AppLogSavedView;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  if (!input.user) {
    sendUnauthorized(input.sendError);
    return;
  }

  const name = typeof (input.body as { name?: unknown } | null | undefined)?.name === "string"
    ? (input.body as { name: string }).name.trim()
    : "";
  const normalizedFilters = normalizeSavedViewFilters(
    (input.body as { filters?: unknown } | null | undefined)?.filters,
  );

  if (!name || name.length > 80) {
    input.sendError(
      400,
      "logging_saved_view_name_invalid",
      "Saved view name is required and must be <= 80 characters",
    );
    return;
  }

  if (!normalizedFilters) {
    input.sendError(400, "logging_saved_view_filters_invalid", "filters must be an object");
    return;
  }

  const savedView = input.createSavedView({
    ownerUserId: input.user.id,
    name,
    filters: normalizedFilters,
  });

  input.res.status(201).json({ ok: true, data: savedView });
};

export const handleSavedViewsDelete = (input: {
  res: Pick<Response, "json">;
  user: AppUser | undefined;
  idParam: string | string[] | undefined;
  deleteSavedView: (id: string, ownerUserId: string) => boolean;
  sendError: (status: number, code: string, message: string) => void;
}): void => {
  if (!input.user) {
    sendUnauthorized(input.sendError);
    return;
  }

  const id = readParam(input.idParam).trim();
  if (!id) {
    input.sendError(400, "logging_saved_view_id_invalid", "Saved view id is required");
    return;
  }

  const removed = input.deleteSavedView(id, input.user.id);
  if (!removed) {
    input.sendError(404, "logging_saved_view_not_found", "Saved view not found");
    return;
  }

  input.res.json({ ok: true, id });
};
