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
    return String((row as Record<string, unknown>)[String(rowKey)]);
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

  if (loading) {
    return (
      <tbody>
        {Array.from({ length: 5 }).map((_, i) => (
          <tr key={i} className="border-b border-line-soft">
            {selectable && <td className="px-[14px] h-[58px] w-10" />}
            {columns.map((col) => (
              <td key={String(col.accessorKey)} className="px-[14px] h-[58px]">
                <div className="h-4 w-full bg-muted animate-pulse rounded-[4px]" />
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
          <td colSpan={columns.length + (selectable ? 1 : 0)} className="px-[14px] py-12 text-center text-body-small text-muted-foreground">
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
            tabIndex={onRowClick ? 0 : undefined}
            aria-selected={selectedIds ? selected : undefined}
            onKeyDown={(e) => {
              if (onRowClick && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                onRowClick(row);
              }
            }}
            className={cn(
              "border-b border-line-soft last:border-b-0 transition-colors duration-[120ms] focus-visible:outline-offset-[-2px]",
              onRowClick && "cursor-pointer hover:bg-primary-soft/40",
              selected && "bg-primary-soft shadow-[inset_3px_0_0_var(--primary)] hover:bg-primary-soft"
            )}
          >
            {selectable && (
              <td className="px-[14px] h-[58px] w-10">
                <Checkbox
                  checked={selected}
                  onChange={(e) => handleRowSelect(row, e as unknown as React.ChangeEvent<HTMLInputElement>)}
                  aria-label={`Select row ${rowIndex + 1}`}
                />
              </td>
            )}
            {columns.map((column) => (
              <td
                key={String(column.accessorKey)}
                className={cn("px-[14px] h-[58px] align-middle text-body-small", column.className)}
                style={{ width: column.width, minWidth: column.minWidth, maxWidth: column.maxWidth }}
              >
                {column.cell
                  ? column.cell((row as Record<string, unknown>)[String(column.accessorKey)], row)
                  : String((row as Record<string, unknown>)[String(column.accessorKey)] ?? "")}
              </td>
            ))}
          </tr>
        );
      })}
    </tbody>
  );
}