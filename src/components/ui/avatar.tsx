"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

const AVATAR_SIZE = {
  sm: "h-8 w-8 text-xs",
  md: "h-10 w-10 text-sm",
  lg: "h-12 w-12 text-base",
} as const;

/**
 * Avatar with an initials fallback.
 *
 * Renders `<img>` when a `src` is provided and the image loads; otherwise
 * derives a monogram from `name` or `fallback`. The `src` is deliberately
 * required to be a remote or local asset URL, never data from a user email.
 */
export interface AvatarProps extends React.ImgHTMLAttributes<HTMLImageElement> {
  /** Fallback text, derived from `name` when absent. */
  fallback?: string;
  name?: string;
  /** Visual size. */
  size?: "sm" | "md" | "lg";
  /** Renders initials instead of an image entirely. */
  initials?: boolean;
}

function initialsOf(source?: string): string {
  if (!source) {
    return "•";
  }
  const parts = source.trim().split(/[\s]+/).filter(Boolean);
  if (parts.length === 0) {
    return "•";
  }
  if (parts.length === 1) {
    return parts[0]!.slice(0, 2).toUpperCase();
  }
  return `${parts[0]![0] ?? ""}${parts[1]![0] ?? ""}`.toUpperCase();
}

export function Avatar({
  fallback,
  name,
  size = "md",
  className,
  src,
  alt,
  ...props
}: AvatarProps) {
  const [imageFailed, setImageFailed] = React.useState(false);
  const showImage = Boolean(src) && !imageFailed;
  const initials = initialsOf(name);

  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-surface-secondary text-muted-foreground font-semibold",
        AVATAR_SIZE[size],
        className
      )}
      title={name}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- `src` is caller-supplied.
        <img
          src={src}
          alt={alt ?? ""}
          className="size-full object-cover"
          onError={() => setImageFailed(true)}
          {...props}
        />
      ) : (
        <span aria-hidden className="select-none">
          {fallback ?? initials}
        </span>
      )}
    </span>
  );
}

Avatar.displayName = "Avatar";