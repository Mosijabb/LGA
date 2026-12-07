// ---------------------------------------------------------------------------
// Document checks on read (server)
// ---------------------------------------------------------------------------
// Runs the document validator for stored application documents. Checks are a
// pure function of the document text and the current Master CV, so they are
// computed when documents are shown rather than stored (no schema change), and
// always reflect the latest edit and the current Master CV.
import "server-only";

import { getMasterCvContent } from "@/lib/db/repositories/profile";
import { logger } from "@/lib/logger";
import { asValidatedKind, masterCvToText, validateDocument, type DocumentValidation } from "./validate-document";

/** The current Master CV as reference text, or null when there is none (or it cannot be read). */
export async function loadMasterCvText(workspaceId: string): Promise<string | null> {
  const result = await getMasterCvContent(workspaceId);
  if (!result.ok) {
    logger.warn("document checks: could not read the Master CV", { workspaceId });
    return null;
  }
  return result.data ? masterCvToText(result.data.normalized) : null;
}

/** Validate one stored document. Returns null for kinds the validator does not cover. */
export function checkStoredDocument(
  doc: { kind: string; content: string },
  masterText: string | null,
  job: { title: string; company: string; location: string | null }
): DocumentValidation | null {
  const kind = asValidatedKind(doc.kind);
  if (!kind) return null;
  return validateDocument({
    content: doc.content,
    kind,
    masterText,
    // The letter may quote the job's own title, company and location.
    allowedText: [job.title, job.company, job.location ?? ""].join("\n"),
  });
}
