// ---------------------------------------------------------------------------
// /api/applications/[id]/documents/[docId]
// ---------------------------------------------------------------------------
//   GET   -> one stored document version (workspace-scoped), with content
//   PATCH -> save a manual edit as a NEW version (documents are immutable)
// Both include `checks`: the document validator's result against the current
// Master CV (see validate-document.ts), or null for an unknown document kind.
// Editing never overwrites a prior version, so the original generation is kept.
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { ok, fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { checkStoredDocument, loadMasterCvText } from "@/features/applications/document-checks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const paramsSchema = z.object({
  id: z.string().min(1).max(64),
  docId: z.string().min(1).max(64),
});

const editSchema = z.object({
  content: z.string().min(1).max(200_000),
});

async function loadDocument(workspaceId: string, applicationId: string, docId: string) {
  return prisma.applicationDocument.findFirst({
    where: { id: docId, applicationId, workspaceId },
    include: { application: { select: { job: { select: { title: true, company: true, location: true } } } } },
  });
}

/** Validator results for a document version against the current Master CV. */
async function documentChecks(workspaceId: string, doc: { kind: string; content: string }, job: { title: string; company: string; location: string | null }) {
  return checkStoredDocument(doc, await loadMasterCvText(workspaceId), job);
}

export const GET = route(async ({ workspace, params }) => {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return fail(appErrors.validation("Invalid document reference."), 400);
  const doc = await loadDocument(workspace.workspaceId, parsed.data.id, parsed.data.docId);
  if (!doc) return fail(appErrors.notFound("Document not found."), 404);
  return ok({
    document: {
      id: doc.id,
      kind: doc.kind,
      version: doc.version,
      title: doc.title,
      format: doc.format,
      content: doc.content,
      updatedAt: doc.updatedAt,
      checks: await documentChecks(workspace.workspaceId, doc, doc.application.job),
    },
  });
});

export const PATCH = route(async ({ request, workspace, params }) => {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return fail(appErrors.validation("Invalid document reference."), 400);
  const body = await request.json().catch(() => null);
  const edit = editSchema.safeParse(body);
  if (!edit.success) return fail(appErrors.validation("Document content is required."), 400);

  const source = await loadDocument(workspace.workspaceId, parsed.data.id, parsed.data.docId);
  if (!source) return fail(appErrors.notFound("Document not found."), 404);

  // Next version for this (application, kind). The unique index guards races.
  const created = await prisma.$transaction(async (tx) => {
    const last = await tx.applicationDocument.findFirst({
      where: { applicationId: source.applicationId, kind: source.kind },
      orderBy: { version: "desc" },
      select: { version: true },
    });
    return tx.applicationDocument.create({
      data: {
        workspaceId: workspace.workspaceId,
        applicationId: source.applicationId,
        kind: source.kind,
        version: (last?.version ?? 0) + 1,
        title: source.title,
        format: source.format,
        content: edit.data.content,
      },
    });
  });

  return ok({
    document: {
      id: created.id,
      kind: created.kind,
      version: created.version,
      title: created.title,
      format: created.format,
      content: created.content,
      updatedAt: created.updatedAt,
      checks: await documentChecks(workspace.workspaceId, created, source.application.job),
    },
  }, { status: 201 });
});
