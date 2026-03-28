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

  return (
    <div
      className={
        className ??
        "flex items-center justify-between text-xs text-ink-500 dark:text-slate-400"
      }
    >
      <span>
        Showing {startDisplay}-{endDisplay} of {totalItems}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          disabled={safePage <= 1}
          className="rounded border border-surface-200 px-2 py-1 disabled:opacity-50 dark:border-slate-700"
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
          className="rounded border border-surface-200 px-2 py-1 disabled:opacity-50 dark:border-slate-700"
        >
          Next
        </button>
      </div>
    </div>
  );
};

