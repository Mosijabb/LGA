"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/components/auth/session-provider";
import { Spinner } from "@/components/ui/spinner";

/**
 * LGA entry point at `/`.
 *
 * Replaces the AppTemplate landing page. The root route is an auth guard:
 *  - while the session is resolving, a neutral loading shell is shown
 *    (no landing page, demo content, or branding);
 *  - logged-out visitors are sent to `/login` (LGA login/signup);
 *  - authenticated visitors are sent to `/dashboard` (the LGA dashboard).
 *
 * Redirects run in an effect after hydration so the session cookie
 * (httpOnly) can be resolved via `/api/auth/me` without a build-time
 * server request that would fail at prerender.
 */
export default function Home() {
  const router = useRouter();
  const { context, loading } = useSession();

  // Wait for the session to resolve before navigating; avoids flashing
  // the wrong destination and keeps server-rendered output stable.
  useEffect(() => {
    if (loading) return;
    void (context ? router.replace("/dashboard") : router.replace("/login"));
  }, [router, context, loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner label="Loading" />
      </div>
    );
  }

  return null;
}
