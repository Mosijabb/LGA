"use client";

import { ChevronUp, ChevronDown, FilterX, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ColumnDef } from "./types";

interface ColumnHeaderProps<T> {
  column: ColumnDef<T>;
  sorted: boolean;
  direction: "asc" | "desc";
  onSort: (key: string) => void;
  onFilter: (key: string, value: string | string[]) => void;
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
    if (column.enableSorting) onSort(column.accessorKey as string);
  };

  return (
    <th
      scope="col"
      className={cn(
        "px-3 py-2 text-left text-xs font-medium text-muted-foreground uppercase tracking-wider",
        "border-b border-border bg-surface-secondary",
        "select-none",
        column.enableSorting && "cursor-pointer hover:text-foreground",
        column.headerClassName
      )}
      style={{ width: column.width, minWidth: column.minWidth, maxWidth: column.maxWidth }}
      onClick={handleClick}
    >
      <div className="flex items-center gap-1.5">
        <span>{column.header}</span>
        {column.enableSorting && sorted && <SortIndicator direction={direction} />}
        {column.enableFiltering && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFilter(column.accessorKey as string, []);
            }}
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