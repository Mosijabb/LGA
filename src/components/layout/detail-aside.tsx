"use client";

import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

/**
 * Reference `.detail` panel: a sticky 410px column at xl and up, and a slide-in
 * drawer with a scrim below xl. Escape and the scrim call `onClose`.
 *
 * Render it as the second child of a grid that uses `detailGridClass`.
 */
export function DetailAside({
  open,
  onClose,
  label,
  hideColumnWhenClosed = false,
  placeholder,
  children,
}: {
  /** Whether a record is selected. Controls the drawer below xl. */
  open: boolean;
  onClose: () => void;
  label: string;
  /** Hide the xl column entirely when nothing is selected (e.g. board views). */
  hideColumnWhenClosed?: boolean;
  /** Shown in the xl column when nothing is selected. */
  placeholder?: React.ReactNode;
  children?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  // Below xl the panel is an overlay drawer: move keyboard focus into it when it
  // opens and hand it back to the row that opened it when it closes. At xl it
  // is an inline column, so focus stays where the user is.
  const asideRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open || window.matchMedia("(min-width: 80rem)").matches) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    asideRef.current?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  return (
    <>
      {open ? (
        <div aria-hidden className="fixed inset-0 z-40 bg-scrim xl:hidden" onClick={onClose} />
      ) : null}
      <aside
        ref={asideRef}
        tabIndex={-1}
        aria-label={label}
        className={cn(
          "overflow-auto overscroll-contain border-border bg-card focus:outline-none",
          // drawer (below xl)
          "fixed inset-y-0 right-0 z-50 w-[min(460px,100%)] border-l shadow-modal transition-transform duration-[250ms] ease-[cubic-bezier(.2,.7,.2,1)]",
          open ? "translate-x-0" : "translate-x-[102%]",
          // column (xl and up)
          "xl:sticky xl:top-[68px] xl:z-auto xl:max-h-[calc(100vh-84px)] xl:w-auto xl:translate-x-0 xl:rounded-lg xl:border xl:shadow-subtle xl:transition-none",
          hideColumnWhenClosed && !open && "xl:hidden"
        )}
      >
        {open ? children : (placeholder ?? null)}
      </aside>
    </>
  );
}

/** Grid for a list plus a DetailAside column (reference `.split`). */
export function detailGridClass(withColumn = true): string {
  return cn("grid items-start gap-3", withColumn && "xl:grid-cols-[minmax(0,1fr)_410px]");
}

/** Reference `.empty` block, used as a DetailAside placeholder. */
export function DetailPlaceholder({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-5 py-12 text-center text-muted-foreground">
      <b className="mb-1 block text-[14.5px] font-semibold text-foreground">{title}</b>
      {children}
    </div>
  );
}
