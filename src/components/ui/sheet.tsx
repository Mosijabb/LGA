"use client";

import * as React from "react";
import { Dialog, DialogContent, DialogTrigger, DialogClose } from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  side?: "left" | "right" | "top" | "bottom";
  title?: string;
  description?: string;
  className?: string;
}

export function Sheet({ open, onOpenChange, children, side = "right", title, description, className }: SheetProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "flex h-full max-h-full w-full max-w-[480px] p-0 shadow-lg",
          side === "right" && "right-0 top-0 h-screen",
          side === "left" && "left-0 top-0 h-screen",
          side === "top" && "top-0 left-0 w-screen",
          side === "bottom" && "bottom-0 left-0 w-screen",
          className
        )}
      >
        <div className="flex h-full flex-col">
          {(title || description) && (
            <div className="flex items-start justify-between gap-4 border-b border-border px-4 py-4">
              <div>
                {title && <h2 className="text-base font-semibold text-foreground">{title}</h2>}
                {description && <p className="text-sm text-muted-foreground">{description}</p>}
              </div>
              <DialogClose asChild>
                <Button variant="ghost" size="icon" aria-label="Close">
                  <X className="size-4" />
                </Button>
              </DialogClose>
            </div>
          )}
          <div className="flex-1 overflow-y-auto p-4">{children}</div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export { DialogTrigger } from "@radix-ui/react-dialog";