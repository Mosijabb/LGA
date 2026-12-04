import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

import { connectDb, createTenant, fixture, makeTempDir } from "./cv-import-helpers";

// ---------------------------------------------------------------------------
// Lifecycle, failure-safety, retry and idempotency tests against PostgreSQL.
// ---------------------------------------------------------------------------

const prisma: PrismaClient | null = await connectDb();
const dbSuite = prisma ? describe : describe.skip;

type StorageMod = typeof import("@/lib/storage/document-storage");
let pipeline: typeof import("@/features/cv-management/import/pipeline");
let repo: typeof import("@/lib/db/repositories/cv-import");
let mod: StorageMod;
let root: string;

beforeAll(async () => {
  if (!prisma) return;
  root = await makeTempDir("lga-cv-life-");
  pipeline = await import("@/features/cv-management/import/pipeline");
  repo = await import("@/lib/db/repositories/cv-import");
  mod = await import("@/lib/storage/document-storage");
});

afterAll(async () => {
  await prisma?.$disconnect();
});

const meta = { characterCount: 5, wordCount: 1, truncated: false, warnings: [], durationMs: 1 };

async function seedPending(workspaceId: string, sha: string) {
  const created = await repo.createCvImport({
    workspaceId,
    filename: "a.pdf",
    mimeType: "application/pdf",
    sizeBytes: 10,
    sha256: sha.padEnd(64, "0"),
    storageKey: `cv-imports/${workspaceId}/x.pdf`,
  });
  if (!created.ok) throw created.error;
  return created.data.record.id;
}

dbSuite("CV import lifecycle (PostgreSQL)", () => {
  it("walks PENDING -> PROCESSING -> EXTRACTED and rejects illegal transitions (#18)", async () => {
    const { workspaceId } = await createTenant(prisma!, "life");
    const id = await seedPending(workspaceId, "a1");
    expect((await repo.getCvImport(workspaceId, id)).ok).toBe(true);

    // Cannot finish something that was never claimed.
    const early = await repo.completeCvImportExtraction({
      workspaceId, id, text: "x", pageCount: 1, parser: "t", meta,
    });
    expect(early.ok && early.data).toBe(false);

    const claim = await repo.claimCvImportForProcessing(workspaceId, id);
    expect(claim.ok && claim.data?.status).toBe("PROCESSING");

    // A second claim loses.
    const second = await repo.claimCvImportForProcessing(workspaceId, id);
    expect(second.ok && second.data).toBeNull();

    const done = await repo.completeCvImportExtraction({
      workspaceId, id, text: "hello", pageCount: 1, parser: "t", meta,
    });
    expect(done.ok && done.data).toBe(true);
    const final = await repo.getCvImport(workspaceId, id);
    expect(final.ok && final.data?.status).toBe("EXTRACTED");

    // EXTRACTED is terminal: cannot be re-claimed or flipped to FAILED.
    const reclaim = await repo.claimCvImportForProcessing(workspaceId, id);
    expect(reclaim.ok && reclaim.data).toBeNull();
    const flip = await repo.finishCvImportWithoutText({
      workspaceId, id, status: "FAILED", errorCode: "EXTRACTION_FAILED", errorMessage: "x", parser: null, pageCount: null,
    });
    expect(flip.ok && flip.data).toBe(false);
    expect((await repo.getCvImportText(workspaceId, id)).ok).toBe(true);
  });

  it("reclaims an abandoned PROCESSING row but not a fresh one", async () => {
    const { workspaceId } = await createTenant(prisma!, "stale");
    const id = await seedPending(workspaceId, "b2");
    const t0 = new Date();
    await repo.claimCvImportForProcessing(workspaceId, id, t0);

    const fresh = await repo.claimCvImportForProcessing(workspaceId, id, new Date(t0.getTime() + 60_000));
    expect(fresh.ok && fresh.data).toBeNull();

    const stale = await repo.claimCvImportForProcessing(workspaceId, id, new Date(t0.getTime() + 10 * 60_000));
    expect(stale.ok && stale.data?.attemptCount).toBe(2);
  });

  it("failed extraction does not corrupt records: no text, original kept, others untouched (#19)", async () => {
    const { workspaceId } = await createTenant(prisma!, "fail");
    const storage = new mod.FilesystemDocumentStorage(root);

    const good = await pipeline.importCvDocument(
      { workspaceId, filename: "good.pdf", declaredMimeType: null, bytes: fixture("multipage.pdf") },
      { storage }
    );
    const goodBefore = await prisma!.upload.findUniqueOrThrow({ where: { id: good.record.id } });

    // Encrypted PDF passes upload validation (valid signature) but fails extraction.
    const bad = await pipeline.importCvDocument(
      { workspaceId, filename: "locked.pdf", declaredMimeType: null, bytes: fixture("encrypted.pdf") },
      { storage }
    );
    expect(bad.record.status).toBe("FAILED");
    expect(bad.record.errorCode).toBe("PDF_ENCRYPTED");
    expect(bad.record.errorMessage).toMatch(/password/i);

    const badRow = await prisma!.upload.findUniqueOrThrow({ where: { id: bad.record.id } });
    expect(badRow.extractedText).toBeNull();
    expect((await storage.get(badRow.storageKey))?.equals(fixture("encrypted.pdf"))).toBe(true);

    const goodAfter = await prisma!.upload.findUniqueOrThrow({ where: { id: good.record.id } });
    expect(goodAfter.extractedText).toBe(goodBefore.extractedText);
    expect(goodAfter.status).toBe("EXTRACTED");
    expect(goodAfter.updatedAt.getTime()).toBe(goodBefore.updatedAt.getTime());
  });

  it("does not retry permanent failures (#20)", async () => {
    const { workspaceId } = await createTenant(prisma!, "perm");
    const storage = new mod.FilesystemDocumentStorage(root);
    const { record } = await pipeline.importCvDocument(
      { workspaceId, filename: "locked.pdf", declaredMimeType: null, bytes: fixture("encrypted.pdf") },
      { storage }
    );
    const retry = await pipeline.retryCvImport(workspaceId, record.id, { storage });
    expect(retry.outcome).toBe("not_retryable");
    expect(retry.record.attemptCount).toBe(1);
  });
});
