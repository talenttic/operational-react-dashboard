import { createLogEvent } from "@shared/logging";
import { useLogStore } from "./LogStore";
export const useAppLogger = () => {
    const { pushLog } = useLogStore();
    const log = (direction, source, event, payload, status, correlationId) => {
        pushLog(createLogEvent({
            direction,
            source,
            event,
            payload,
            status,
            correlationId,
        }));
    };
    return { log };
};
