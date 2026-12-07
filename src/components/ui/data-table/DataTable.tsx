"use client";

import { useState, useEffect, useCallback } from "react";
import { Columns } from "lucide-react";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTableProps } from "./types";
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

  useEffect(() => {
    const initial: Record<string, boolean> = {};
    columns.forEach((col) => {
      initial[String(col.accessorKey)] = true;
    });
    setColumnVisibility(initial);
  }, [columns]);

  const visibleColumns = columns.filter((col) => columnVisibility[String(col.accessorKey)] !== false);

  const handleSelectAll = useCallback((checked: boolean) => {
    if (!onSelectionChange) return;
    if (checked) {
      onSelectionChange(data.map((row) => (typeof rowKey === "function" ? rowKey(row) : String((row as Record<string, unknown>)[String(rowKey)]))));
    } else {
      onSelectionChange([]);
    }
  }, [data, onSelectionChange, rowKey]);

  return (
    <div className={cn("rounded-[12px] border border-border bg-card shadow-[var(--shadow)] overflow-hidden", className)}>
      {showColumnVisibility && (
        <div className="flex items-center justify-between px-4 py-2 border-b border-border bg-muted">
          <div className="flex items-center gap-2">
            <Columns className="size-4 text-muted-foreground" />
            <span className="text-label font-medium text-foreground">Columns</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const allVisible = columns.every((c) => columnVisibility[String(c.accessorKey)] !== false);
                const next = !allVisible;
                const newVisibility: Record<string, boolean> = {};
                columns.forEach((c) => {
                  newVisibility[String(c.accessorKey)] = next;
                });
                setColumnVisibility(newVisibility);
              }}
              className="text-body-small text-primary hover:underline"
            >
              {columns.every((c) => columnVisibility[String(c.accessorKey)] !== false) ? "Hide all" : "Show all"}
            </button>
          </div>
        </div>
      )}
      <div className="relative">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]" role="grid">
            <thead>
              <tr>
                {selectable && (
                  <th scope="col" className="px-[14px] h-[36px] w-10 border-b border-border bg-muted/40">
                    <Checkbox
                      checked={
                        selectedIds && selectedIds.length === data.length && data.length > 0
                          ? true
                          : selectedIds && selectedIds.length > 0 && selectedIds.length < data.length
                          ? "indeterminate"
                          : false
                      }
                      onCheckedChange={handleSelectAll}
                      aria-label="Select all rows"
                    />
                  </th>
                )}
                {visibleColumns.map((column) => (
                  <ColumnHeader<T>
                    key={String(column.accessorKey)}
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