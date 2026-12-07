/**
 * Next.js instrumentation hook: runs once when a server instance starts.
 *
 * Validates the server environment up front (`src/lib/env/validate.ts`), so a
 * bad deployment fails at boot with a clear list of problems instead of on the
 * first request:
 *
 *  - production (`next start` / Vercel runtime): errors abort startup (fail closed).
 *  - development: errors and warnings are logged; the dev server keeps running.
 *  - `next build`: skipped (runtime-only secrets may be absent at build time).
 *
 * Messages name variables only; values are never printed.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.NEXT_PHASE === "phase-production-build") return;

  const { formatEnvReport, validateServerEnv } = await import("@/lib/env/validate");
  const result = validateServerEnv(process.env);
  const report = formatEnvReport(result);

  if (!result.ok) {
    if (process.env.NODE_ENV === "production" || process.env.VERCEL_ENV === "production") {
      console.error(report);
      throw new Error("Refusing to start: invalid environment configuration (see the list above).");
    }
    console.error(report);
    return;
  }
  if (result.warnings.length > 0) console.warn(report);
}
