import type { ReactNode } from "react";

export type WorkflowTimelineEventBase = {
  id: string;
  eventType: string;
  createdAt: string;
  stepId?: string | null;
  correlationId?: string | null;
};

type WorkflowTimelinePanelProps<TEvent extends WorkflowTimelineEventBase> = {
  title: string;
  events: TEvent[];
  loading?: boolean;
  onRefresh?: () => void | Promise<void>;
  testId: string;
  refreshTestId?: string;
  emptyText?: string;
  renderDetails?: (event: TEvent) => ReactNode;
};

export const WorkflowTimelinePanel = <TEvent extends WorkflowTimelineEventBase>(
  props: WorkflowTimelinePanelProps<TEvent>,
) => {
  const {
    title,
    events,
    loading = false,
    onRefresh,
    testId,
    refreshTestId,
    emptyText = "No events recorded yet.",
    renderDetails,
  } = props;

  return (
    <div className="mt-3 rounded-md border border-ink-200 p-3 dark:border-slate-700" data-testid={testId}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink-700 dark:text-slate-200">{title}</p>
        {onRefresh ? (
          <button
            type="button"
            onClick={() => void onRefresh()}
            disabled={loading}
            className="rounded-lg border border-surface-300 bg-white px-2 py-1 text-xs font-medium text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            data-testid={refreshTestId}
          >
            {loading ? "Refreshing..." : "Refresh Events"}
          </button>
        ) : null}
      </div>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-ink-200 dark:border-slate-700">
              <th className="py-1.5">Time</th>
              <th className="py-1.5">Event</th>
              <th className="py-1.5">Step</th>
              <th className="py-1.5">Correlation</th>
              {renderDetails ? <th className="py-1.5">Details</th> : null}
            </tr>
          </thead>
          <tbody>
            {events.map((event) => (
              <tr key={event.id} className="border-b border-ink-100 dark:border-slate-800">
                <td className="py-1.5">{event.createdAt}</td>
                <td className="py-1.5">{event.eventType}</td>
                <td className="py-1.5">{event.stepId ?? "n/a"}</td>
                <td className="py-1.5 font-mono">{event.correlationId ?? "n/a"}</td>
                {renderDetails ? <td className="py-1.5">{renderDetails(event)}</td> : null}
              </tr>
            ))}
            {events.length === 0 ? (
              <tr>
                <td colSpan={renderDetails ? 5 : 4} className="py-2 text-ink-500 dark:text-slate-400">
                  {emptyText}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </div>
  );
};
