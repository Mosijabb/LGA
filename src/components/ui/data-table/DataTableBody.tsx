"use client";

import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { ColumnDef } from "./types";

interface DataTableBodyProps<T> {
  columns: ColumnDef<T>[];
  data: T[];
  rowKey: keyof T | ((row: T) => string);
  onRowClick?: (row: T) => void;
  selectedIds?: string[];
  onSelectionChange?: (selectedIds: string[]) => void;
  selectable?: boolean;
  emptyMessage?: string;
  loading?: boolean;
}

export function DataTableBody<T>({
  columns,
  data,
  rowKey,
  onRowClick,
  selectedIds,
  onSelectionChange,
  selectable,
  emptyMessage,
  loading,
}: DataTableBodyProps<T>) {
  const getRowKey = (row: T) => {
    if (typeof rowKey === "function") return rowKey(row);
    return String((row as Record<string, unknown>)[rowKey]);
  };

  const isSelected = (row: T) => {
    if (!selectedIds) return false;
    return selectedIds.includes(getRowKey(row));
  };

  const handleRowSelect = (row: T, e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onSelectionChange) return;
    const key = getRowKey(row);
    const newSelected = e.target.checked
      ? [...(selectedIds || []), key]
      : (selectedIds || []).filter((id) => id !== key);
    onSelectionChange(newSelected);
  };

  const handleSelectAll = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!onSelectionChange) return;
    if (e.target.checked) {
      onSelectionChange(data.map(getRowKey));
    } else {
      onSelectionChange([]);
    }
  };

  if (loading) {
    return (
      <tbody>
        {Array.from({ length: 5 }).map((_, i) => (
          <tr key={i} className="border-b border-border">
            {selectable && <td className="px-3 py-3 w-10" />}
            {columns.map((col) => (
              <td key={col.accessorKey as string} className="px-3 py-3">
                <div className="h-4 w-full bg-surface-secondary animate-pulse rounded" />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    );
  }

  if (data.length === 0) {
    return (
      <tbody>
        <tr>
          <td colSpan={columns.length + (selectable ? 1 : 0)} className="px-3 py-8 text-center text-sm text-muted-foreground">
            {emptyMessage || "No data"}
          </td>
        </tr>
      </tbody>
    );
  }

  return (
    <tbody>
      {data.map((row, rowIndex) => {
        const key = getRowKey(row);
        const selected = isSelected(row);
        return (
          <tr
            key={key}
            onClick={() => onRowClick?.(row)}
            className={cn(
              "border-b border-border last:border-b-0 transition-colors",
              onRowClick && "cursor-pointer hover:bg-surface-secondary",
              selected && "bg-primary/5"
            )}
          >
            {selectable && (
              <td className="px-3 py-3 w-10">
                <Checkbox
                  checked={selected}
                  onChange={(e) => handleRowSelect(row, e as unknown as React.ChangeEvent<HTMLInputElement>)}
                  aria-label={`Select row ${rowIndex + 1}`}
                />
              </td>
            )}
            {columns.map((column) => (
              <td
                key={column.accessorKey as string}
                className={cn("px-3 py-3 text-sm", column.className)}
                style={{ width: column.width, minWidth: column.minWidth, maxWidth: column.maxWidth }}
              >
                {column.cell
                  ? column.cell((row as Record<string, unknown>)[column.accessorKey as string], row)
                  : String((row as Record<string, unknown>)[column.accessorKey as string] ?? "")}
              </td>
            ))}
          </tr>
        );
      })}
    </tbody>
  );
}