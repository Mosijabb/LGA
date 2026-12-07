"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";

import { Button } from "@/components/ui/button";

interface PaginationProps {
  pageIndex: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (pageIndex: number) => void;
  onPageSizeChange: (pageSize: number) => void;
}

const PAGE_SIZES = [10, 25, 50, 100];

export function Pagination({ pageIndex, pageSize, totalCount, onPageChange, onPageSizeChange }: PaginationProps) {
  const total = Number.isFinite(totalCount) ? totalCount : 0;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const start = total === 0 ? 0 : pageIndex * pageSize + 1;
  const end = Math.min((pageIndex + 1) * pageSize, total);
  const atStart = pageIndex === 0;
  const atEnd = pageIndex >= pageCount - 1;

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-line-soft bg-muted/40 px-3.5 py-2.5 sm:flex-row">
      <div className="text-[13px] tabular-nums text-muted-foreground">
        {start}–{end} of {total}
      </div>
      <div className="flex items-center gap-3">
        <label className="flex items-center gap-2 text-[13px] text-muted-foreground">
          Rows
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="sel h-[30px] text-[13px]"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" className="size-[30px]" onClick={() => onPageChange(0)} disabled={atStart} aria-label="First page">
            <ChevronsLeft className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" className="size-[30px]" onClick={() => onPageChange(pageIndex - 1)} disabled={atStart} aria-label="Previous page">
            <ChevronLeft className="size-4" aria-hidden />
          </Button>
          <span className="min-w-[4.5rem] text-center text-[13px] tabular-nums text-foreground">
            {pageIndex + 1} / {pageCount}
          </span>
          <Button variant="ghost" size="icon" className="size-[30px]" onClick={() => onPageChange(pageIndex + 1)} disabled={atEnd} aria-label="Next page">
            <ChevronRight className="size-4" aria-hidden />
          </Button>
          <Button variant="ghost" size="icon" className="size-[30px]" onClick={() => onPageChange(pageCount - 1)} disabled={atEnd} aria-label="Last page">
            <ChevronsRight className="size-4" aria-hidden />
          </Button>
        </div>
      </div>
    </div>
  );
}
