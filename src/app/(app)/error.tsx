"use client";

import { RouteError } from "@/components/feedback/route-error";

/**
 * Fallback for signed-in pages without their own `error.tsx` (Home,
 * application detail, preferences). It renders inside the shell, so the
 * navigation stays usable after an error.
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <RouteError error={error} reset={reset} />;
}
