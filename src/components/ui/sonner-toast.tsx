"use client";

import * as React from "react";
import { Toaster, toast as sonnerToast } from "sonner";

/**
 * Sonner-based toast provider wrapper.
 *
 * Renders `<Sonner />` (the toast display) and exposes a `toast` function via
 * context so any client component can call `toast({ title, description })`
 * without importing sonner directly.
 *
 * @example
 * ```tsx
 * <ToastProvider>
 *   {children}
 * </ToastProvider>
 *
 * // In any client component:
 * const { toast } = useToast();
 * toast({ title: "Saved", description: "Your changes were saved." });
 * ```
 */

const ToastContext = React.createContext<{
  toast: typeof sonnerToast;
} | null>(null);

export interface ToastProviderProps extends React.HTMLAttributes<HTMLDivElement> {
  children?: React.ReactNode;
}

export function ToastProvider({ children, className }: ToastProviderProps) {
  const [toastFn] = React.useState(() => sonnerToast);

  const value = React.useMemo(
    () => ({ toast: toastFn }),
    [toastFn]
  );

  return (
    <ToastContext.Provider value={value}>
      <div className={className}>{children}</div>
      <Toaster
        richColors
        position="bottom-right"
        className="pointer-events-auto"
      />
    </ToastContext.Provider>
  );
}

ToastProvider.displayName = "ToastProvider";

/**
 * Hook to access the toast function. Call inside a component that is a
 * descendant of `<ToastProvider>`.
 */
export function useToast() {
  const context = React.useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider.");
  }
  return context;
}

/** Re-export the sonner toast function as a named export for convenience when
 * the hook isn't available (e.g. outside React render).
 */
export { sonnerToast as toast };