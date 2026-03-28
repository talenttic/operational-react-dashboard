import React from "react";

type TablePaginationProps = {
  totalItems: number;
  page: number;
  pageSize: number;
  onPageChange: (page: number) => void;
  className?: string;
};

export const TablePagination: React.FC<TablePaginationProps> = ({
  totalItems,
  page,
  pageSize,
  onPageChange,
  className,
}) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * pageSize;
  const startDisplay = totalItems === 0 ? 0 : start + 1;
  const endDisplay = Math.min(start + pageSize, totalItems);
  const hasMultiplePages = totalPages > 1;

  return (
    <div
      className={
        className ??
        "flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
      }
    >
      <span>
        {hasMultiplePages
          ? `Showing ${startDisplay}-${endDisplay} of ${totalItems}`
          : `${totalItems} ${totalItems === 1 ? "item" : "items"}`}
      </span>
      {hasMultiplePages ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={safePage <= 1}
            className="rounded border border-surface-300 bg-white px-2 py-1 text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Prev
          </button>
          <span>
            Page {safePage}/{totalPages}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            disabled={safePage >= totalPages}
            className="rounded border border-surface-300 bg-white px-2 py-1 text-ink-700 transition hover:bg-surface-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
};
