export type LogDirection = "in" | "out";

export type LogSource =
  | "ui"
  | "dataProvider"
  | "authProvider"
  | "workflowProvider"
  | "api"
  | "socket"
  | "system";

export interface AppLogEvent {
  id: string;
  timestamp: string;
  direction: LogDirection;
  source: LogSource;
  event: string;
  correlationId?: string;
  payload?: unknown;
  status?: "ok" | "error";
}

export const createLogEvent = (
  partial: Omit<AppLogEvent, "id" | "timestamp">,
): AppLogEvent => {
  return {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    ...partial,
  };
};
