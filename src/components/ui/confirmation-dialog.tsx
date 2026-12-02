"use client";

import * as React from "react";
import { AlertTriangle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type ConfirmationVariant = "default" | "destructive";

export interface ConfirmationDialogProps {
  /** Whether the dialog is open. Controlled. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  /** Custom content rendered between header and footer. */
  children?: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void;
  onCancel?: () => void;
  variant?: ConfirmationVariant;
  /** Disables both actions while an async confirm is in flight. */
  isConfirming?: boolean;
  className?: string;
}

/**
 * Modal that owns its own confirm/cancel flow.
 *
 * The destructive variant only changes the confirm button's colour and adds
 * a warning icon; it does **not** bypass the confirm step. Call `onConfirm`
 * with the actual mutation; pass `isConfirming` to disable both buttons
 * while the operation is in flight.
 *
 * @example
 * ```tsx
 * const [open, setOpen] = useState(false);
 * <ConfirmationDialog
 *   open={open}
 *   onOpenChange={setOpen}
 *   title="Delete this project?"
 *   description="This action cannot be undone."
 *   variant="destructive"
 *   onConfirm={handleDelete}
 * />
 * ```
 */
export function ConfirmationDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  onConfirm,
  onCancel,
  variant = "default",
  isConfirming = false,
  className,
}: ConfirmationDialogProps) {
  const isDestructive = variant === "destructive";

  const handleCancel = () => {
    onCancel?.();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("max-w-md", className)}>
        <DialogHeader>
          <div className="flex items-start gap-3">
            <div
              className={cn(
                "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
                isDestructive
                  ? "bg-danger/10 text-danger"
                  : "bg-surface-secondary text-muted-foreground"
              )}
            >
              <AlertTriangle className="size-4" aria-hidden />
            </div>
            <div className="space-y-1">
              <DialogTitle>{title}</DialogTitle>
              {description ? (
                <DialogDescription>{description}</DialogDescription>
              ) : null}
            </div>
          </div>
        </DialogHeader>
        {children ? <div className="text-sm text-muted-foreground">{children}</div> : null}
        <DialogFooter>
          <Button variant="outline" onClick={handleCancel} disabled={isConfirming}>
            {cancelLabel}
          </Button>
          <Button
            variant={isDestructive ? "danger" : "primary"}
            loading={isConfirming}
            onClick={() => onConfirm()}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

ConfirmationDialog.displayName = "ConfirmationDialog";