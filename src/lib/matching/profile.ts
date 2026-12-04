// ---------------------------------------------------------------------------
// Master CV -> matching profile (shared loader)
// ---------------------------------------------------------------------------
// THE one place that resolves a workspace's active Master CV and builds the
// matching profile. The match route (for an early, clear validation) and the
// background matcher both call this, so the "no Master CV" case is handled
// identically everywhere and can never degrade into an empty-profile match.
//
// Server-only: it reads the database and must never be reachable from a client
// bundle.
import "server-only";

import type { MasterCv } from "@prisma/client";

import { getMasterCvContent } from "@/lib/db/repositories/profile";
import type { AppError } from "@/lib/errors/app-error";
import { masterCvToProfile } from "./mappers";
import type { CandidateProfileInput } from "./types";

export type MatchProfileResult =
  | {
      ok: true;
      masterCv: MasterCv;
      /** The validated, normalized Master CV content (canonical keys). */
      content: Record<string, unknown>;
      profile: CandidateProfileInput;
    }
  | { ok: false; missing: true; message: string }
  | { ok: false; missing: false; error: AppError };

/** A user-safe message shown whenever a match is attempted without a Master CV. */
export const NO_MASTER_CV_MESSAGE =
  "Create your Master CV before matching jobs. Import your CV in the CV section to get started.";

/**
 * Load the workspace's active Master CV and build the matching profile.
 *
 * Returns a discriminated result so callers can distinguish "no master CV yet"
 * (a clear, actionable validation error) from a database failure, without ever
 * producing a profile that silently scores against empty candidate facts.
 */
export async function loadMatchProfile(workspaceId: string): Promise<MatchProfileResult> {
  const result = await getMasterCvContent(workspaceId);
  if (!result.ok) {
    return { ok: false, missing: false, error: result.error };
  }
  if (!result.data) {
    return { ok: false, missing: true, message: NO_MASTER_CV_MESSAGE };
  }
  const { masterCv, content } = result.data;
  return {
    ok: true,
    masterCv,
    content: content as unknown as Record<string, unknown>,
    profile: masterCvToProfile(masterCv, null),
  };
}
