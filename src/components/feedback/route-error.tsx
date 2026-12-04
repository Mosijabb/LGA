"use client";

// ---------------------------------------------------------------------------
// RouteError — reusable client error boundary body
// ---------------------------------------------------------------------------
// Per-route `error.tsx` files render this so a failure in one segment shows a
// recoverable message (with retry) instead of a blank screen. Details are logged
// server-side; only a generic message reaches the client.
import * as React from "react";

import { ErrorState } from "@/components/feedback/error-state";
import { logger } from "@/lib/logger";

export function RouteError({
  error,
  reset,
  title = "Something went wrong",
}: {
  error: Error & { digest?: string };
  reset: () => void;
  title?: string;
}) {
  React.useEffect(() => {
    logger.error("route.error", { message: error.message, digest: error.digest });
  }, [error]);

  return (
    <ErrorState
      title={title}
      description="An unexpected error occurred on this page. Try again — if it keeps happening, contact support with the reference below."
      onRetry={reset}
      retryLabel="Try again"
    />
  );
}
