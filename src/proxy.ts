import { NextResponse, type NextRequest } from "next/server";

import { safeNextPath, sharedWorkspaceEnabled } from "@/lib/workspace/access-mode";

/** Must match SESSION_COOKIE in src/lib/auth/session.ts (that module is server-only). */
const SESSION_COOKIE = "lga_session";

/**
 * Optimistic auth redirect for pages.
 *
 * - Sign-in required (production, or LGA_SHARED_WORKSPACE=false): a page request
 *   without a session cookie goes to /login?next=<path>. The cookie is only
 *   checked for presence here; pages still validate the session server-side
 *   (and redirect to /login when it is invalid or expired).
 * - Open-access mode (local development): /login is not needed, so it goes to /.
 *
 * API routes are excluded; they answer 401 themselves.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const isLogin = pathname === "/login";

  if (sharedWorkspaceEnabled()) {
    return isLogin ? NextResponse.redirect(new URL("/", request.url)) : NextResponse.next();
  }

  if (isLogin || request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  const url = new URL("/login", request.url);
  const next = safeNextPath(pathname + search);
  if (next !== "/") url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  // Pages only: skip API routes, Next internals and files with an extension.
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
