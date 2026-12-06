"use client";

import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ColumnDef } from "./types";

interface FilterRowProps<T> {
  columns: ColumnDef<T>[];
  filters: Record<string, string | string[]>;
  onFilterChange: (filters: Record<string, string | string[]>) => void;
}

export function FilterRow<T>({ columns, filters, onFilterChange }: FilterRowProps<T>) {
  return (
    <tr className="border-b border-border bg-surface-secondary">
      {columns.map((column) => (
        <td key={column.accessorKey as string} className="px-3 py-2">
          {column.enableFiltering ? (
            <div className="flex items-center gap-1">
              {column.filterOptions && column.filterOptions.length > 0 ? (
                <Select
                  value={Array.isArray(filters[column.accessorKey as string])
                    ? filters[column.accessorKey as string]
                    : filters[column.accessorKey as string]
                    ? [filters[column.accessorKey as string]]
                    : []}
                  onValueChange={(value) => {
                    const newFilters = { ...filters };
                    if (value && value.length > 0) {
                      newFilters[column.accessorKey as string] = value;
                    } else {
                      delete newFilters[column.accessorKey as string];
                    }
                    onFilterChange(newFilters);
                  }}
                >
                  <SelectTrigger className="h-8 w-full min-w-[8rem]">
                    <SelectValue placeholder="All" />
                  </SelectTrigger>
                  <SelectContent>
                    {column.filterOptions.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input
                  type="text"
                  placeholder={`Filter ${column.header}...`}
                  value={String(filters[column.accessorKey as string] || "")}
                  onChange={(e) => {
                    const newFilters = { ...filters };
                    const value = e.target.value;
                    if (value) {
                      newFilters[column.accessorKey as string] = value;
                    } else {
                      delete newFilters[column.accessorKey as string];
                    }
                    onFilterChange(newFilters);
                  }}
                  className="h-8 min-w-[8rem]"
                />
              )}
            </div>
          ) : null}
        </td>
      ))}
    </tr>
  );
}