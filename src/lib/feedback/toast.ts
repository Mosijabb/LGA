"use client";

import {
  ToastProvider as SonnerToastProvider,
  useToast as useSonnerToast,
  toast,
} from "@/components/ui/sonner-toast";

/**
 * Thin wrapper around the Sonner-based toast provider so the root layout and
 * any feature can use a shared `ToastProvider` without importing Sonner
 * directly everywhere.
 *
 * Usage:
 * ```tsx
 * <ToastProvider>
 *   {children}
 * </ToastProvider>
 * ```
 * Then in any client component:
 * ```tsx
 * const { toast } = useToast();
 * toast({ title: "Saved", description: "Your changes were saved." });
 * ```
 */

export { toast };
export { useSonnerToast as useToast };
export { SonnerToastProvider as ToastProvider };