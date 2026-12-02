"use client";

import { Toaster, toast as sonnerToast } from "sonner";

import { cn } from "@/lib/utils";

/**
 * Centralized toast API built on Sonner.
 *
 * Features import this module rather than `sonner` directly, so wording and
 * durations stay consistent and `<ToastProvider />` remains the single
 * renderer.
 *
 * Duration policy:
 *  - success / info / warning are short (5s)
 *  - errors stay visible longer (10s) because they carry actionable detail
 */
const BASE_DURATION = 5_000;
const ERROR_DURATION = 10_000;

const VARIANT_CLASS: Record<ToastLevel, string> = {
  success: "text-success",
  info: "text-foreground",
  warning: "text-warning",
  error: "text-danger",
};

export type ToastLevel = "success" | "info" | "warning" | "error";

export interface ToastOptions {
  /** Overrides the per-level default duration. */
  duration?: number;
  /** Extra class names merged onto the toast. */
  className?: string;
}

function dispatch(
  level: ToastLevel,
  message: string,
  options?: ToastOptions
): string | number {
  return sonnerToast[level](message, {
    duration: options?.duration ?? (level === "error" ? ERROR_DURATION : BASE_DURATION),
    className: cn(VARIANT_CLASS[level], options?.className),
  });
}

/**
 * The single toast surface for the app.
 *
 * Every feature uses one of these methods. Direct `sonner` imports bypass the
 * duration policy and are discouraged.
 */
export const toast = {
  success: (message: string, options?: ToastOptions) => dispatch("success", message, options),
  info: (message: string, options?: ToastOptions) => dispatch("info", message, options),
  warning: (message: string, options?: ToastOptions) => dispatch("warning", message, options),
  error: (message: string, options?: ToastOptions) => dispatch("error", message, options),
  /** Remove every toast on screen (useful after a navigation). */
  dismiss: () => sonnerToast.dismiss(),
};

/**
 * The single `<Toaster />` the root layout renders once.
 *
 * `closeButton` gives keyboard and touch users a way to dismiss a toast early.
 */
export function ToastProvider() {
  return <Toaster richColors position="top-right" closeButton />;
}
