import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../auth/apiFetch";
import type { WorkflowTimelineEventBase } from "../components/WorkflowTimelinePanel";

type UseWorkflowTimelineOptions = {
  endpoint: string | null;
  emptyOnEndpointChange?: boolean;
  onError?: (message: string) => void;
};

type UseWorkflowTimelineResult<TEvent extends WorkflowTimelineEventBase> = {
  events: TEvent[];
  loading: boolean;
  refresh: () => Promise<void>;
  setEvents: (events: TEvent[]) => void;
};

export const useWorkflowTimeline = <TEvent extends WorkflowTimelineEventBase>(
  options: UseWorkflowTimelineOptions,
): UseWorkflowTimelineResult<TEvent> => {
  const { endpoint, emptyOnEndpointChange = true, onError } = options;
  const [events, setEvents] = useState<TEvent[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!endpoint) {
      setEvents([]);
      return;
    }
    setLoading(true);
    try {
      const response = await apiFetch(endpoint);
      if (!response.ok) {
        throw new Error(`Failed to load timeline events (${response.status})`);
      }
      const json = (await response.json()) as { data?: TEvent[] };
      setEvents(json.data ?? []);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to load timeline events";
      onError?.(message);
    } finally {
      setLoading(false);
    }
  }, [endpoint, onError]);

  useEffect(() => {
    if (!endpoint) {
      setEvents([]);
      return;
    }
    if (emptyOnEndpointChange) {
      setEvents([]);
    }
    void refresh();
  }, [emptyOnEndpointChange, endpoint, refresh]);

  return { events, loading, refresh, setEvents };
};
