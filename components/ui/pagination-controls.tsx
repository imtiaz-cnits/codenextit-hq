"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const DEFAULT_PAGE_SIZE = 20;

export interface PaginationState<T> {
  page: number;
  setPage: React.Dispatch<React.SetStateAction<number>>;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
  pageItems: T[];
  resetPage: () => void;
}

/**
 * Pure, lint-clean client pagination hook. Automatically clamps page when
 * filters/searches reduce the item count (no setState inside useEffect).
 */
export function usePagination<T>(
  items: readonly T[],
  pageSize: number = DEFAULT_PAGE_SIZE
): PaginationState<T> {
  const [page, setPage] = React.useState(1);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalItems);

  const pageItems = React.useMemo(
    () => items.slice(startIndex, endIndex),
    [items, startIndex, endIndex]
  );

  const resetPage = React.useCallback(() => {
    setPage(1);
  }, []);

  return {
    page: safePage,
    setPage,
    pageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    pageItems,
    resetPage,
  };
}

function buildPageNumbers(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push("ellipsis");
  for (let i = left; i <= right; i++) {
    pages.push(i);
  }
  if (right < total - 1) pages.push("ellipsis");
  pages.push(total);
  return pages;
}

interface DataPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  className?: string;
}

/**
 * Modern, mobile-responsive Invoice-themed pagination bar.
 * Automatically stays hidden when totalItems <= pageSize.
 */
export function DataPagination({
  page,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  className,
}: DataPaginationProps) {
  if (totalItems <= pageSize || totalPages <= 1) {
    return null;
  }

  const pageNumbers = buildPageNumbers(page, totalPages);

  return (
    <div
      className={cn(
        "flex flex-col sm:flex-row items-center justify-between gap-3 rounded-2xl border border-primary/12 bg-card/75 cnit-glow-surface px-4 py-2.5 text-xs",
        className
      )}
    >
      <p className="text-muted-foreground tabular-nums">
        Showing{" "}
        <span className="font-semibold text-foreground">
          {startIndex + 1}–{endIndex}
        </span>{" "}
        of <span className="font-semibold text-foreground">{totalItems}</span>
      </p>

      <div className="flex flex-wrap items-center justify-center gap-1">
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={page <= 1}
          onClick={() => onPageChange(1)}
          aria-label="First page"
          className="hidden sm:inline-flex h-8 w-8 rounded-lg border-border/60 bg-background/70 cursor-pointer"
        >
          <ChevronsLeft className="h-3.5 w-3.5" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          aria-label="Previous page"
          className="h-8 rounded-lg border-border/60 bg-background/70 px-2.5 text-xs cursor-pointer"
        >
          <ChevronLeft className="h-3.5 w-3.5 sm:mr-1" />
          <span className="hidden sm:inline">Prev</span>
        </Button>

        {/* Mobile compact page indicator */}
        <span className="sm:hidden px-2.5 font-mono tabular-nums text-[11px] font-semibold text-foreground">
          {page} / {totalPages}
        </span>

        {/* Desktop numbered buttons */}
        <div className="hidden sm:flex items-center gap-1">
          {pageNumbers.map((item, idx) =>
            item === "ellipsis" ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-muted-foreground select-none"
              >
                …
              </span>
            ) : (
              <Button
                key={item}
                type="button"
                variant={item === page ? "default" : "outline"}
                size="icon"
                onClick={() => onPageChange(item)}
                aria-label={`Page ${item}`}
                aria-current={item === page ? "page" : undefined}
                className={cn(
                  "h-8 w-8 rounded-lg font-mono text-xs tabular-nums cursor-pointer",
                  item === page
                    ? "gradient-primary text-primary-foreground border-0 shadow-sm"
                    : "border-border/60 bg-background/70 hover:bg-primary/10 hover:text-primary hover:border-primary/30"
                )}
              >
                {item}
              </Button>
            )
          )}
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          aria-label="Next page"
          className="h-8 rounded-lg border-border/60 bg-background/70 px-2.5 text-xs cursor-pointer"
        >
          <span className="hidden sm:inline">Next</span>
          <ChevronRight className="h-3.5 w-3.5 sm:ml-1" />
        </Button>

        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={page >= totalPages}
          onClick={() => onPageChange(totalPages)}
          aria-label="Last page"
          className="hidden sm:inline-flex h-8 w-8 rounded-lg border-border/60 bg-background/70 cursor-pointer"
        >
          <ChevronsRight className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}
