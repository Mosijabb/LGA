"use client";

import { useState, useRef, useEffect } from "react";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, GripVertical } from "lucide-react";

interface SplitPaneProps {
  left: React.ReactNode;
  right: React.ReactNode;
  defaultSplit?: number;
  minLeft?: number;
  minRight?: number;
  onSplitChange?: (leftPercent: number) => void;
  className?: string;
  leftClassName?: string;
  rightClassName?: string;
}

export function SplitPane({
  left,
  right,
  defaultSplit = 60,
  minLeft = 20,
  minRight = 20,
  onSplitChange,
  className,
  leftClassName,
  rightClassName,
}: SplitPaneProps) {
  const [leftPercent, setLeftPercent] = useState(defaultSplit);
  const [dragging, setDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLeftPercent(defaultSplit);
  }, [defaultSplit]);

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
  };

  useEffect(() => {
    if (!dragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const newLeftPercent = ((e.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(minLeft, Math.min(100 - minRight, newLeftPercent));
      setLeftPercent(clamped);
      onSplitChange?.(clamped);
    };

    const handleMouseUp = () => {
      setDragging(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [dragging, minLeft, minRight, onSplitChange]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex h-full w-full overflow-hidden",
        className
      )}
    >
      <div
        className={cn(
          "flex h-full flex-col overflow-hidden transition-all duration-150",
          leftClassName
        )}
        style={{ width: `${leftPercent}%`, minWidth: `${minLeft}%`, maxWidth: `${100 - minRight}%` }}
      >
        {left}
      </div>
      <button
        type="button"
        className={cn(
          "relative flex h-full items-center justify-center w-px cursor-col-resize bg-transparent border-x border-border",
          "hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
          dragging && "bg-primary/20"
        )}
        onMouseDown={handleMouseDown}
        aria-label="Resize panels"
        tabIndex={0}
      >
        <GripVertical className="size-6 text-muted-foreground/50" />
        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gradient-to-t from-transparent via-primary/30 to-transparent" />
      </button>
      <div
        className={cn(
          "flex h-full flex-col overflow-hidden transition-all duration-150",
          rightClassName
        )}
        style={{ width: `${100 - leftPercent}%`, minWidth: `${minRight}%`, maxWidth: `${100 - minLeft}%` }}
      >
        {right}
      </div>
    </div>
  );
}