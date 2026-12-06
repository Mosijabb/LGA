"use client";

import { useState, useRef, useEffect } from "react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { ColumnDef } from "./types";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";

interface FilterRowProps<T> {
  columns: ColumnDef<T>[];
  filters: Record<string, string | string[]>;
  onFilterChange: (filters: Record<string, string | string[]>) => void;
}

// Simple multi-select dropdown using Popover pattern
function MultiSelect({
  value = [],
  onValueChange,
  options,
  placeholder = "All",
  className,
}: {
  value: string[];
  onValueChange: (value: string[]) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (triggerRef.current?.contains(e.target as Node)) return;
      if (contentRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const displayValue = value.length === 0
    ? placeholder
    : value.length === 1
      ? options.find((o) => o.value === value[0])?.label || value[0]
      : `${value.length} selected`;

  return (
    <div className={cn("relative inline-block w-full min-w-[8rem]", className)}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!open)}
        className={cn(
          "flex h-8 w-full items-center justify-between gap-2 rounded-md border border-border bg-background px-3 py-2 text-sm",
          "placeholder:text-muted-foreground",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring focus-visible:ring-offset-1",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "hover:border-primary/50"
        )}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span>{displayValue}</span>
        <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground", open && "rotate-180")} />
      </button>
      {open && (
        <div
          ref={contentRef}
          className="relative z-modal max-h-60 min-w-[8rem] overflow-auto rounded-md border border-border bg-surface-elevated shadow-modal animate-in fade-in-0"
          style={{ marginTop: 4 }}
        >
          {options.map((opt) => (
            <label
              key={opt.value}
              className="flex w-full cursor-default items-center gap-2 rounded-sm py-2 pl-2 pr-8 text-sm"
              onMouseEnter={(e) => e.currentTarget.classList.add("bg-surface-secondary")}
              onMouseLeave={(e) => e.currentTarget.classList.remove("bg-surface-secondary")}
            >
              <Checkbox
                checked={value.includes(opt.value)}
                onCheckedChange={(checked) => {
                  const newValue = checked
                    ? [...value, opt.value]
                    : value.filter((v) => v !== opt.value);
                  onValueChange(newValue);
                }}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function FilterRow<T>({ columns, filters, onFilterChange }: FilterRowProps<T>) {
  return (
    <tr className="border-b border-border bg-surface-secondary">
      {columns.map((column) => (
        <td key={String(column.accessorKey)} className="px-3 py-2">
          {column.enableFiltering ? (
            <div className="flex items-center gap-1">
              {column.filterOptions && column.filterOptions.length > 0 ? (
                <MultiSelect
                  value={
                    ((): string[] => {
                      const val = filters[String(column.accessorKey)];
                      if (Array.isArray(val)) return val;
                      if (val) return [val];
                      return [];
                    })()
                  }
                  onValueChange={(value) => {
                    const newFilters = { ...filters };
                    const key = String(column.accessorKey);
                    if (value.length > 0) {
                      newFilters[key] = value;
                    } else {
                      delete newFilters[key];
                    }
                    onFilterChange(newFilters);
                  }}
                  options={column.filterOptions}
                  placeholder="All"
                  className="h-8 w-full min-w-[8rem]"
                />
              ) : (
                <Input
                  type="text"
                  placeholder={`Filter ${column.header}...`}
                  value={String(filters[String(column.accessorKey)] || "")}
                  onChange={(e) => {
                    const newFilters = { ...filters };
                    const key = String(column.accessorKey);
                    const value = e.target.value;
                    if (value) {
                      newFilters[key] = value;
                    } else {
                      delete newFilters[key];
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