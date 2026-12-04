import { NextResponse, type NextRequest } from "next/server";

/**
 * Route guard for workspace pages.
 *
 * Workspace pages load data through `getWorkspaceContext`, which throws when the
 * request has no session. Without login, that surfaces as a generic error page.
 * This proxy sends visitors without a session cookie to `/` instead.
 *
 * This is a presence check only. The cookie is not validated here; the page
 * loaders and API routes still verify the session server-side.
 */
const SESSION_COOKIE = "lga_session";

const WORKSPACE_PATHS = [
  "/dashboard",
  "/cv",
  "/discover",
  "/matches",
  "/applications",
  "/settings",
  "/agent",
  "/workflow",
];

function isWorkspacePath(pathname: string): boolean {
  return WORKSPACE_PATHS.some((base) => pathname === base || pathname.startsWith(`${base}/`));
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!isWorkspacePath(pathname)) {
    return NextResponse.next();
  }
  if (request.cookies.has(SESSION_COOKIE)) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL("/", request.url));
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
