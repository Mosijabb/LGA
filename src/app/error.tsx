"use client";

import * as React from "react";

import { ErrorState } from "@/components/feedback/error-state";
import { logger } from "@/lib/logger";

/**
 * Route handler error boundary.
 *
 * Catches errors thrown in the segment below and renders a recoverable UI using
 * the shared `ErrorState` (instead of a blank screen). Details are logged
 * server-side via the shared logger; only a generic message reaches the client.
 *
 * `reset` re-renders the segment; callers may use it to retry a transient
 * failure without a full navigation.
 */
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  React.useEffect(() => {
    logger.error("route.error", {
      // `digest` is Next's opaque hash for server errors; include it so logs and
      // support reports can be correlated without echoing the message.
      message: error.message,
      digest: error.digest,
    });
  }, [error]);

  return (
    <ErrorState
      title="Something went wrong"
      description="An unexpected error occurred. Try again — if it keeps happening, contact support with the reference below."
      onRetry={reset}
      retryLabel="Try again"
    />
  );
}