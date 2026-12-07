// ---------------------------------------------------------------------------
// GET /api/applications/[id]/documents/[docId]/download[?format=pdf]
// ---------------------------------------------------------------------------
// Downloads one stored document version, workspace-scoped. The Markdown body is
// the canonical source (see the ApplicationDocument model); `format=pdf`
// renders it to an A4 PDF with a selectable text layer (render-pdf.ts).
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import { fail, route } from "@/lib/api/handlers";
import { appErrors } from "@/lib/errors/app-error";
import { safeFilename } from "@/features/applications/document-filename";
import { renderDocumentPdf } from "@/features/applications/render-pdf";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const paramsSchema = z.object({
  id: z.string().min(1).max(64),
  docId: z.string().min(1).max(64),
});

const querySchema = z.object({
  format: z.enum(["markdown", "pdf"]).default("markdown"),
});

export const GET = route(async ({ request, workspace, params }) => {
  const parsed = paramsSchema.safeParse(await params);
  if (!parsed.success) return fail(appErrors.validation("Invalid document reference."), 400);
  const query = querySchema.safeParse({ format: request.nextUrl.searchParams.get("format") ?? undefined });
  if (!query.success) return fail(appErrors.validation("Format must be markdown or pdf."), 400);

  const doc = await prisma.applicationDocument.findFirst({
    where: { id: parsed.data.docId, applicationId: parsed.data.id, workspaceId: workspace.workspaceId },
  });
  if (!doc) return fail(appErrors.notFound("Document not found."), 404);

  if (query.data.format === "pdf") {
    const pdf = await renderDocumentPdf(doc.content, { title: doc.title, author: workspace.user.name });
    return new Response(Buffer.from(pdf.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeFilename(doc.title, doc.version, "pdf")}"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return new Response(doc.content, {
    status: 200,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="${safeFilename(doc.title, doc.version)}"`,
      "Cache-Control": "no-store",
    },
  });
});
