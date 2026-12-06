"use client";

import { cn } from "@/lib/utils";
import { Sparkles, Brain } from "lucide-react";

interface AIBadgeProps {
  editable?: boolean;
  onEdit?: () => void;
  className?: string;
  size?: "sm" | "md";
}

export function AIBadge({ editable = true, onEdit, className, size = "md" }: AIBadgeProps) {
  const sizeClasses = {
    sm: "px-1.5 py-0.5 text-[10px] gap-0.5",
    md: "px-2 py-1 text-xs gap-1",
  };

  return (
    <span className={cn(
      "inline-flex items-center gap-1 rounded-md font-medium",
      "bg-primary/10 text-primary border border-primary/20",
      sizeClasses[size],
      className
    )}>
      <Sparkles className="size-3" aria-hidden />
      <span>AI-generated</span>
      {editable && onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className={cn(
            "ml-1 p-0.5 rounded hover:bg-primary/20 transition-colors",
            "text-primary hover:text-primary-foreground"
          )}
          aria-label="Edit AI-generated content"
        >
          <Brain className="size-3" />
        </button>
      )}
    </span>
  );
}

export function AIGeneratedLabel({ className }: { className?: string }) {
  return (
    <span className={cn(
      "inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium",
      "bg-primary/10 text-primary border border-primary/20",
      className
    )}>
      <Sparkles className="size-3" aria-hidden />
      <span>AI-generated</span>
    </span>
  );
}