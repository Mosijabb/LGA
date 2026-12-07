"use client";

import { ChevronUp, ChevronDown, FilterX } from "lucide-react";
import { cn } from "@/lib/utils";
import { ColumnDef } from "./types";

interface ColumnHeaderProps<T> {
  column: ColumnDef<T>;
  sorted: boolean;
  direction: "asc" | "desc";
  onSort: (sortBy: { key: string; direction: "asc" | "desc" } | null) => void;
  onFilter: (filters: Record<string, string | string[]>) => void;
}

function SortIndicator({ direction }: { direction: "asc" | "desc" }) {
  return direction === "asc" ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />;
}

export function ColumnHeader<T>({
  column,
  sorted,
  direction,
  onSort,
  onFilter,
}: ColumnHeaderProps<T>) {
  const handleClick = () => {
    if (column.enableSorting) {
      const newDirection = sorted && direction === "asc" ? "desc" : "asc";
      onSort({ key: String(column.accessorKey), direction: newDirection });
    }
  };

  const handleFilterClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onFilter({ [String(column.accessorKey)]: [] });
  };

  return (
    <th
      scope="col"
      className={cn(
        "px-[14px] h-[36px] text-left text-[12.5px] font-[550] text-muted-foreground whitespace-nowrap",
        "border-b border-border bg-muted/40",
        "select-none",
        column.enableSorting && "cursor-pointer hover:text-foreground",
        column.headerClassName
      )}
      style={{ width: column.width, minWidth: column.minWidth, maxWidth: column.maxWidth }}
      onClick={handleClick}
    >
      <div className="flex items-center gap-1.5 h-full">
        <span>{column.header}</span>
        {column.enableSorting && sorted && <SortIndicator direction={direction} />}
        {column.enableFiltering && (
          <button
            type="button"
            onClick={handleFilterClick}
            className="ml-auto p-0.5 text-muted-foreground hover:text-foreground"
            aria-label={`Filter ${column.header}`}
          >
            <FilterX className="size-3.5" />
          </button>
        )}
      </div>
    </th>
  );
}