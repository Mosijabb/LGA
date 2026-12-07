// ---------------------------------------------------------------------------
// Master CV from an imported document
// ---------------------------------------------------------------------------
// Builds (or updates) the workspace's Master CV from an extracted CV import.
// The import's extracted text is structured deterministically, validated with
// the canonical schema, and saved through the existing transactional repository
// so every change is captured as a revision. Nothing is invented: content that
// cannot be structured is preserved under `unparsed`.
import "server-only";

import { getCvImportText } from "@/lib/db/repositories/cv-import";
import { getMasterCv, createMasterCv, updateMasterCv } from "@/lib/db/repositories/profile";
import { appErrors } from "@/lib/errors/app-error";
import type { MasterCv } from "@prisma/client";

import { structureCvText, type StructuredCvContent } from "./structure";

export interface BuildMasterFromImportResult {
  masterCv: MasterCv;
  /** True when a new Master CV was created; false when the existing one was updated. */
  created: boolean;
  /** True when content changed (a new revision was recorded). */
  changed: boolean;
  recognizedSections: string[];
  unparsedCount: number;
}

/**
 * Create or update the workspace's Master CV from a finished import.
 * Refuses imports that are not EXTRACTED, so a failed or scanned document can
 * never overwrite the Master CV.
 */
export async function buildMasterCvFromImport(input: {
  workspaceId: string;
  importId: string;
  actorUserId: string | null;
}): Promise<BuildMasterFromImportResult> {
  const textResult = await getCvImportText(input.workspaceId, input.importId);
  if (!textResult.ok) throw textResult.error;
  if (!textResult.data) throw appErrors.notFound("Import not found.");

  const { status, text } = textResult.data;
  if (status !== "EXTRACTED" || !text || text.trim().length === 0) {
    throw appErrors.validation(
      "This CV has no extracted text yet. Upload a text-based PDF or DOCX, or retry the import."
    );
  }

  const structured = structureCvText(text);
  const content = toRecord(structured.content);
  const note = `Structured from imported CV ${input.importId}`;

  const existing = await getMasterCv(input.workspaceId);
  if (!existing.ok) throw existing.error;

  if (!existing.data) {
    const created = await createMasterCv({
      workspaceId: input.workspaceId,
      content,
      actorUserId: input.actorUserId,
      uploadedByUserId: input.actorUserId,
      note,
    });
    if (!created.ok) throw created.error;
    return summarize(created.data, true, true, structured);
  }

  const updated = await updateMasterCv({
    workspaceId: input.workspaceId,
    content,
    actorUserId: input.actorUserId,
    note,
  });
  if (!updated.ok) throw updated.error;
  return summarize(updated.data.masterCv, false, updated.data.changed, structured);
}

function toRecord(content: StructuredCvContent): Record<string, unknown> {
  return JSON.parse(JSON.stringify(content)) as Record<string, unknown>;
}

function summarize(
  masterCv: MasterCv,
  created: boolean,
  changed: boolean,
  structured: ReturnType<typeof structureCvText>
): BuildMasterFromImportResult {
  return {
    masterCv,
    created,
    changed,
    recognizedSections: structured.recognizedSections,
    unparsedCount: structured.content.unparsed?.length ?? 0,
  };
}

