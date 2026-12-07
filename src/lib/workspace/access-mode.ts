// ---------------------------------------------------------------------------
// Access mode: shared open workspace (local development) vs. signed-in only
// ---------------------------------------------------------------------------
// Pure and dependency-free so both the request proxy and the server-side
// workspace resolution use the same rule.

/** Production on Vercel also reports VERCEL_ENV even when NODE_ENV is not "production". */
export function isProductionRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production" || env.VERCEL_ENV === "production";
}

/**
 * Open-access mode: requests without a session use one shared workspace.
 * Always off in production; elsewhere on unless LGA_SHARED_WORKSPACE=false.
 */
export function sharedWorkspaceEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (isProductionRuntime(env)) return false;
  return env.LGA_SHARED_WORKSPACE !== "false";
}

/**
 * Where to send the user after signing in. Only same-origin paths are allowed,
 * so `?next=` cannot be used to redirect to another site.
 */
export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/";
  if (raw.startsWith("/login") || raw.startsWith("/api/")) return "/";
  return raw;
}
