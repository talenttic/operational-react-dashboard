import { randomUUID } from "node:crypto";

export const isoNow = () => new Date().toISOString();

export const asRecord = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
};

export const asString = (value: unknown): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
};

export const asStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item)).filter((item): item is string => Boolean(item));
  }
  const singleton = asString(value);
  return singleton ? [singleton] : [];
};

export const asFiniteNumber = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null;
  }
  return value;
};

export const asBoolean = (value: unknown): boolean | null => {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1" || normalized === "yes") {
      return true;
    }
    if (normalized === "false" || normalized === "0" || normalized === "no") {
      return false;
    }
  }
  return null;
};

export const buildTrelloIngestPayload = (input: { trelloEvent: unknown; sourceRefFallback?: string | null }) => {
  const event = asRecord(input.trelloEvent) ?? {};
  const action = asRecord(event.action) ?? {};
  const actionData = asRecord(action.data) ?? {};
  const card = asRecord(actionData.card) ?? asRecord(event.card) ?? {};
  const board = asRecord(actionData.board) ?? asRecord(event.board) ?? {};
  const brief = asRecord(event.brief) ?? {};

  const sourceRef =
    asString(input.sourceRefFallback) ??
    asString(action.id) ??
    asString(card.id) ??
    asString(event.id) ??
    `trello-ingest-${randomUUID()}`;

  return {
    sourceType: "trello",
    sourceRef,
    trello: {
      boardId: asString(board.id),
      cardId: asString(card.id),
      card: {
        id: asString(card.id),
        idBoard: asString(board.id),
        name: asString(card.name),
        due: asString(card.due),
        assetTier: asString(brief.assetTier) ?? asString(brief.tier),
      },
    },
    brief,
    rawEvent: event,
  };
};
