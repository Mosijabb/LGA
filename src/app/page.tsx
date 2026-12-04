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
 *  - every visitor is sent to `/dashboard` (login/signup is removed for now).
 *
 * Redirects run in an effect after hydration so the session cookie
 * (httpOnly) can be resolved via `/api/auth/me` without a build-time
 * server request that would fail at prerender.
 */
export default function Home() {
  const router = useRouter();
  const { loading } = useSession();

  // Wait for the session check to finish before navigating; keeps the
  // server-rendered output stable.
  useEffect(() => {
    if (loading) return;
    void router.replace("/dashboard");
  }, [router, loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Spinner label="Loading" />
      </div>
    );
  }

  return null;
}
