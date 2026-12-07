"use client";

import { Search } from "lucide-react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Filter bar controls from the reference design (`.filters`, `.sel`, `.range`).
 * Labels are visually hidden for selects (the first option names the filter)
 * and inline for inputs.
 */

export function FilterBar({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div role="toolbar" aria-label={label} className={cn("mb-3 flex flex-wrap items-center gap-2", className)}>
      {children}
    </div>
  );
}

export function FilterSearch({
  id,
  label,
  value,
  onChange,
  placeholder,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative w-full sm:w-64", className)}>
      <Search
        className="pointer-events-none absolute left-[11px] top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <Input
        id={id}
        type="search"
        placeholder={placeholder ?? label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-[34px] bg-card pl-[34px] text-[13.5px] shadow-[var(--shadow)]"
      />
    </div>
  );
}

export function FilterSelect({
  id,
  label,
  value,
  onChange,
  options,
  className,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  className?: string;
}) {
  return (
    <>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className={cn("sel", className)}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </>
  );
}

/** Bordered box with an inline label around a bare input (reference `.range`). */
export function FilterField({
  id,
  label,
  className,
  ...input
}: { id: string; label: string; className?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="flex h-[34px] items-center gap-2 rounded-[6px] border border-border bg-card pl-3 pr-1 text-[13.5px] font-medium shadow-[var(--shadow)]">
      <label htmlFor={id} className="whitespace-nowrap text-text-2">
        {label}
      </label>
      <input
        id={id}
        {...input}
        className={cn(
          "h-7 min-w-0 rounded-[4px] border-0 bg-transparent px-1.5 text-[13.5px] text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          className
        )}
      />
    </div>
  );
}
