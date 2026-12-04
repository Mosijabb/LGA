import { readdir } from "node:fs/promises";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

import { connectDb, createTenant, fixture, makeTempDir } from "./cv-import-helpers";

// ---------------------------------------------------------------------------
// Retry safety and idempotency against PostgreSQL. Extraction is real; only the
// storage driver is wrapped to inject a transient read failure / count reads.
// ---------------------------------------------------------------------------

const prisma: PrismaClient | null = await connectDb();
const dbSuite = prisma ? describe : describe.skip;

type StorageMod = typeof import("@/lib/storage/document-storage");
type Storage = import("@/lib/storage/document-storage").DocumentStorage;
let pipeline: typeof import("@/features/cv-management/import/pipeline");
let mod: StorageMod;
let root: string;

beforeAll(async () => {
  if (!prisma) return;
  root = await makeTempDir("lga-cv-retry-");
  pipeline = await import("@/features/cv-management/import/pipeline");
  mod = await import("@/lib/storage/document-storage");
});

afterAll(async () => {
  await prisma?.$disconnect();
});

/** Wraps a real storage: counts reads and can fail the first N reads. */
function instrument(inner: Storage, failFirstReads = 0) {
  const state = { gets: 0 };
  const storage: Storage = {
    driver: inner.driver,
    durable: inner.durable,
    put: (k, b, o) => inner.put(k, b, o),
    delete: (k) => inner.delete(k),
    get: async (k) => {
      state.gets += 1;
      if (state.gets <= failFirstReads) throw new Error("simulated transient storage failure");
      return inner.get(k);
    },
  };
  return { storage, state };
}

dbSuite("CV import retries and idempotency (PostgreSQL)", () => {
  it("retries a transient failure from the stored original and then succeeds (#20)", async () => {
    const { workspaceId } = await createTenant(prisma!, "retry");
    const { storage, state } = instrument(new mod.FilesystemDocumentStorage(root), 1);

    const first = await pipeline.importCvDocument(
      { workspaceId, filename: "cv.pdf", declaredMimeType: null, bytes: fixture("multipage.pdf") },
      { storage }
    );
    expect(first.record.status).toBe("FAILED");
    expect(first.record.errorCode).toBe("STORAGE_READ_FAILED");

    const retry = await pipeline.retryCvImport(workspaceId, first.record.id, { storage });
    expect(retry.outcome).toBe("reprocessed");
    expect(retry.record.status).toBe("EXTRACTED");
    expect(retry.record.errorCode).toBeNull();
    expect(retry.record.attemptCount).toBe(2);
    expect(state.gets).toBe(2);

    // Retrying a finished import is a no-op: no further reads, no new attempt.
    const again = await pipeline.retryCvImport(workspaceId, first.record.id, { storage });
    expect(again.outcome).toBe("already_extracted");
    expect(again.record.attemptCount).toBe(2);
    expect(state.gets).toBe(2);
  });

  it("deduplicates an identical re-upload instead of reprocessing (#20)", async () => {
    const { workspaceId } = await createTenant(prisma!, "dedupe");
    const { storage, state } = instrument(new mod.FilesystemDocumentStorage(root));
    const input = { workspaceId, filename: "cv.pdf", declaredMimeType: null, bytes: fixture("multipage.pdf") };

    const first = await pipeline.importCvDocument(input, { storage });
    const second = await pipeline.importCvDocument({ ...input, filename: "renamed.pdf" }, { storage });

    expect(first.deduplicated).toBe(false);
    expect(second.deduplicated).toBe(true);
    expect(second.record.id).toBe(first.record.id);
    expect(second.record.attemptCount).toBe(1);
    expect(state.gets).toBe(1);
    expect(await prisma!.upload.count({ where: { workspaceId, ownerType: "CV_IMPORT" } })).toBe(1);
  });

  it("processes a document once under concurrent uploads and leaves no orphan objects (#20)", async () => {
    const { workspaceId } = await createTenant(prisma!, "race");
    const { storage, state } = instrument(new mod.FilesystemDocumentStorage(root));
    const input = { workspaceId, filename: "cv.docx", declaredMimeType: null, bytes: fixture("cv.docx") };

    const results = await Promise.all(Array.from({ length: 5 }, () => pipeline.importCvDocument(input, { storage })));

    expect(new Set(results.map((r) => r.record.id)).size).toBe(1);
    expect(results.filter((r) => !r.deduplicated)).toHaveLength(1);
    expect(state.gets).toBe(1); // extracted exactly once
    const row = await prisma!.upload.findFirstOrThrow({ where: { workspaceId } });
    expect(row.status).toBe("EXTRACTED");
    expect(row.attemptCount).toBe(1);

    // Exactly one stored object for this workspace: losers cleaned up theirs.
    const dir = path.join(root, "cv-imports", workspaceId);
    expect(await readdir(dir)).toHaveLength(1);
  });

  it("allows the same file in different workspaces (dedupe is per workspace)", async () => {
    const a = await createTenant(prisma!, "wsa");
    const b = await createTenant(prisma!, "wsb");
    const storage = new mod.FilesystemDocumentStorage(root);
    const bytes = fixture("cv.docx");
    const ra = await pipeline.importCvDocument(
      { workspaceId: a.workspaceId, filename: "cv.docx", declaredMimeType: null, bytes },
      { storage }
    );
    const rb = await pipeline.importCvDocument(
      { workspaceId: b.workspaceId, filename: "cv.docx", declaredMimeType: null, bytes },
      { storage }
    );
    expect(ra.record.id).not.toBe(rb.record.id);
    expect(rb.deduplicated).toBe(false);
  });
});
