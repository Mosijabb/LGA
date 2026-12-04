import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";
import { ok, fail, route } from "@/lib/api/handlers";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { storeBytes, extractText, readBytes, mimeKind, MAX_UPLOAD_BYTES } from "@/lib/storage/upload";
import { appErrors } from "@/lib/errors/app-error";

export const dynamic = "force-dynamic";

// Documents imported through /api/cv/import (ownerType CV_IMPORT) are managed by
// that pipeline: their originals live in object storage and their text is kept
// separate from the Master CV. The legacy routes below must neither list nor
// link them (linking would overwrite the Master CV from a disk read that cannot
// succeed for them).
const LEGACY_UPLOADS = { ownerType: { not: "CV_IMPORT" } } as const;

export const GET = route(async ({ workspace }) => {
  const uploads = await prisma.upload.findMany({
    where: { workspaceId: workspace.workspaceId, ...LEGACY_UPLOADS },
    select: {
      id: true, filename: true, mimeType: true, sizeBytes: true, status: true, variant: true,
      storageKey: true, createdAt: true, updatedAt: true, ownerType: true, ownerId: true,
    },
    orderBy: { createdAt: "desc" },
  });
  return ok({ uploads });
});

const upsertCvSchema = z.object({
  uploadId: z.string().min(1),
  name: z.string().min(1).max(120).optional(),
  careerObjective: z.string().max(2000).optional(),
  preferencesJson: z.record(z.string(), z.unknown()).optional(),
});

export const PATCH = route(async ({ request, workspace }) => {
  const body = await request.json().catch(() => null);
  const parsed = upsertCvSchema.safeParse(body);
  if (!parsed.success) return fail(appErrors.validation("Invalid CV update"), 400);

  const upload = await prisma.upload.findFirst({
    where: { id: parsed.data.uploadId, workspaceId: workspace.workspaceId, ...LEGACY_UPLOADS },
  });
  if (!upload) return fail(appErrors.notFound("Upload not found"), 404);

  // Read stored bytes and extract text so the Master CV is built from the
  // actual document content (works for PDF/DOCX/txt/md/csv).
  let extractedText: string | null = null;
  try {
    const bytes = await readBytes(upload.storageKey);
    const mime = upload.mimeType as import("@/lib/storage/upload").MimeKind;
    extractedText = await extractText(bytes, mime);
  } catch {
    // Extraction is non-fatal; the upload record remains.
  }

  const contentJson: Record<string, unknown> = {
    source: "upload",
    sourceFile: upload.filename,
    extractedText: extractedText ?? null,
    extractedAt: extractedText ? new Date().toISOString() : null,
  };

  const masterCv = await prisma.masterCv.upsert({
    where: { workspaceId: workspace.workspaceId },
    update: {
      contentJson: contentJson as Prisma.InputJsonValue,
      careerObjective: parsed.data.careerObjective ?? null,
      preferencesJson: (parsed.data.preferencesJson ?? {}) as Prisma.InputJsonValue,
      completeness: extractedText ? 60 : 0,
    },
    create: {
      workspaceId: workspace.workspaceId,
      contentJson: contentJson as Prisma.InputJsonValue,
      careerObjective: parsed.data.careerObjective ?? null,
      preferencesJson: (parsed.data.preferencesJson ?? {}) as Prisma.InputJsonValue,
      completeness: extractedText ? 60 : 0,
      uploadedByUserId: workspace.user.id,
    },
  });

  await prisma.upload.update({
    where: { id: upload.id },
    data: { status: "READY", ownerType: "MASTER_CV", ownerId: masterCv.id },
  });

  return ok({ masterCv, extractedText });
});

export async function POST(request: NextRequest) {
  try {
    const workspaceCtx = await getWorkspaceContext(request);
    if (!workspaceCtx.workspaceId) return fail(appErrors.unauthenticated(), 401);

    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) return fail(appErrors.validation("No file provided"), 400);

    const arrayBuffer = await file.arrayBuffer();
    const bytes = Buffer.from(arrayBuffer);
    if (bytes.length > MAX_UPLOAD_BYTES) return fail(appErrors.payloadTooLarge("File exceeds 20 MB"), 413);

    const { storageKey, sha256, sizeBytes } = await storeBytes(bytes, file.name);
    const mime = mimeKind(file.name);

    const upload = await prisma.upload.create({
      data: {
        workspaceId: workspaceCtx.workspaceId,
        filename: file.name,
        mimeType: mime as unknown as string,
        sizeBytes,
        sha256,
        storageKey,
        status: mime === "application/octet-stream" ? "FAILED" : "READY",
        variant: null,
        ownerType: "CV_UPLOAD",
      },
    });

    const extractedText = await extractText(bytes, mime);

    return NextResponse.json(
      ok({ upload: { ...upload, extractedText: extractedText ?? undefined } }),
      { status: 201 }
    );
  } catch (error) {
    return fail(error);
  }
}