// ---------------------------------------------------------------------------
// GET /api/applications/[id]/documents/[docId]/download
// ---------------------------------------------------------------------------
// Downloads one stored document version as a Markdown file. Workspace-scoped.
// The Markdown body is the canonical source (see the ApplicationDocument model).
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { safeFilename } from "@/features/applications/document-filename";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const paramsSchema = z.object({
  id: z.string().min(1).max(64),
  docId: z.string().min(1).max(64),
});

export const GET = route(async ({ workspace, params }) => {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return fail(appErrors.validation("Invalid document reference."), 400);

  const doc = await prisma.applicationDocument.findFirst({
    where: { id: parsed.data.docId, applicationId: parsed.data.id, workspaceId: workspace.workspaceId },
  });
  if (!doc) return fail(appErrors.notFound("Document not found."), 404);

  const filename = safeFilename(doc.title, doc.version);
  return new Response(doc.content, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
