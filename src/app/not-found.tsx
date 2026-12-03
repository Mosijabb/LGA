import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/feedback/empty-state";
import { Button } from "@/components/ui/button";
import { HomeIcon, SearchX } from "lucide-react";

export const metadata: Metadata = { title: "Not found" };

/**
 * 404 page.
 *
 * Uses the shared `EmptyState` so a missing route is legible and gives a clear
 * way back, rather than Next's generic default.
 */
export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <EmptyState
        icon={<SearchX className="size-6" aria-hidden />}
        title="Page not found"
        description="The page you were looking for does not exist or has moved."
        action={
          <Button asChild>
            <Link href="/">
              <HomeIcon className="size-4" aria-hidden />
              Go home
            </Link>
          </Button>
        }
      />
    </div>
  );
}