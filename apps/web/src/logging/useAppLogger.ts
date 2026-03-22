import { createLogEvent, LogDirection, LogSource } from "@shared/logging";
import { useLogStore } from "./LogStore";

export const useAppLogger = () => {
  const { pushLog } = useLogStore();

  const log = (
    direction: LogDirection,
    source: LogSource,
    event: string,
    payload?: unknown,
    status?: "ok" | "error",
    correlationId?: string,
  ) => {
    pushLog(
      createLogEvent({
        direction,
        source,
        event,
        payload,
        status,
        correlationId,
      }),
    );
  };

  return { log };
};
