"use client";

import { useState, useEffect, useCallback } from "react";
import { ChevronUp, ChevronDown, FilterX, Columns, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ColumnDef, DataTableProps } from "./types";
import { ColumnHeader } from "./ColumnHeader";
import { FilterRow } from "./FilterRow";
import { DataTableBody } from "./DataTableBody";
import { Pagination } from "./Pagination";

export function DataTable<T>({
  columns,
  data,
  totalCount,
  pageSize,
  pageIndex,
  sortBy,
  filters = {},
  loading = false,
  emptyMessage,
  rowKey,
  onPageChange,
  onPageSizeChange,
  onSortChange,
  onFilterChange,
  onRowClick,
  onSelectionChange,
  selectedIds,
  selectable = false,
  showColumnVisibility = false,
  className,
}: DataTableProps<T>) {
  const [columnVisibility, setColumnVisibility] = useState<Record<string, boolean>>({});
  const [showColumnMenu, setShowColumnMenu] = useState(false);

  useEffect(() => {
    const initial: Record<string, boolean> = {};
    columns.forEach((col) => {
      initial[col.accessorKey as string] = true;
    });
    setColumnVisibility(initial);
  }, [columns]);

  const visibleColumns = columns.filter((col) => columnVisibility[col.accessorKey as string] !== false);

  const handleSelectAll = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onSelectionChange) return;
    if (e.target.checked) {
      onSelectionChange(data.map((row) => (typeof rowKey === "function" ? rowKey(row) : String((row as Record<string, unknown>)[rowKey]))));
    } else {
      onSelectionChange([]);
    }
  }, [data, onSelectionChange, rowKey]);

  return (
    <div className={cn("rounded-lg border border-border bg-surface overflow-hidden", className)}>
      {showColumnVisibility && (
        <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-surface-secondary">
          <div className="flex items-center gap-2">
            <Columns className="size-4 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">Columns</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const allVisible = columns.every((c) => columnVisibility[c.accessorKey as string] !== false);
                const next = !allVisible;
                const newVisibility: Record<string, boolean> = {};
                columns.forEach((c) => {
                  newVisibility[c.accessorKey as string] = next;
                });
                setColumnVisibility(newVisibility);
              }}
              className="text-xs text-primary hover:underline"
            >
              {columns.every((c) => columnVisibility[c.accessorKey as string] !== false) ? "Hide all" : "Show all"}
            </button>
            <Button variant="ghost" size="icon" onClick={() => setShowColumnMenu(false)} aria-label="Close column menu">
              <X className="size-4" />
            </Button>
          </div>
        </div>
      )}
      <div className="relative">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[800px]" role="grid">
            <thead>
              <tr>
                {selectable && (
                  <th scope="col" className="px-3 py-2 w-10 border-b border-border bg-surface-secondary">
                    <Checkbox
                      checked={selectedIds && selectedIds.length === data.length && data.length > 0}
                      indeterminate={selectedIds && selectedIds.length > 0 && selectedIds.length < data.length}
                      onChange={handleSelectAll}
                      aria-label="Select all rows"
                    />
                  </th>
                )}
                {visibleColumns.map((column) => (
                  <ColumnHeader<T>
                    key={column.accessorKey as string}
                    column={column}
                    sorted={sortBy?.key === column.accessorKey}
                    direction={sortBy?.direction || "asc"}
                    onSort={onSortChange}
                    onFilter={onFilterChange}
                  />
                ))}
              </tr>
              {visibleColumns.some((c) => c.enableFiltering) && (
                <FilterRow<T>
                  columns={visibleColumns}
                  filters={filters}
                  onFilterChange={onFilterChange}
                />
              )}
            </thead>
            <DataTableBody<T>
              columns={visibleColumns}
              data={data}
              rowKey={rowKey}
              onRowClick={onRowClick}
              selectedIds={selectedIds}
              onSelectionChange={onSelectionChange}
              selectable={selectable}
              emptyMessage={emptyMessage}
              loading={loading}
            />
          </table>
        </div>
        <Pagination
          pageIndex={pageIndex}
          pageSize={pageSize}
          totalCount={totalCount}
          onPageChange={onPageChange}
          onPageSizeChange={onPageSizeChange}
        />
      </div>
    </div>
  );
}