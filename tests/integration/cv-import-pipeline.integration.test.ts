import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

// `server-only` throws outside a React Server Component; stub for server-side tests.
vi.mock("server-only", () => ({}));

import { connectDb, createTenant, fixture, makeTempDir } from "./cv-import-helpers";

// ---------------------------------------------------------------------------
// PostgreSQL integration tests for the CV import pipeline, using real PDF/DOCX
// fixtures, the real repository, and a real (filesystem) storage driver. No
// extraction function is mocked.
// ---------------------------------------------------------------------------

const prisma: PrismaClient | null = await connectDb();
const dbSuite = prisma ? describe : describe.skip;

type Pipeline = typeof import("@/features/cv-management/import/pipeline");
type Repo = typeof import("@/lib/db/repositories/cv-import");
type StorageMod = typeof import("@/lib/storage/document-storage");

let pipeline: Pipeline;
let repo: Repo;
let storage: InstanceType<StorageMod["FilesystemDocumentStorage"]>;

beforeAll(async () => {
  if (!prisma) return;
  const root = await makeTempDir("lga-cv-import-");
  pipeline = await import("@/features/cv-management/import/pipeline");
  repo = await import("@/lib/db/repositories/cv-import");
  const mod: StorageMod = await import("@/lib/storage/document-storage");
  storage = new mod.FilesystemDocumentStorage(root);
});

afterAll(async () => {
  await prisma?.$disconnect();
});

const upload = (workspaceId: string, name: string, file: string, mime?: string) =>
  pipeline.importCvDocument(
    { workspaceId, filename: name, declaredMimeType: mime ?? null, bytes: fixture(file) },
    { storage }
  );

dbSuite("CV import pipeline: persistence (PostgreSQL)", () => {
  it("persists the original file and the extracted text for a PDF (#16, #17)", async () => {
    const { workspaceId } = await createTenant(prisma!, "pdf");
    const bytes = fixture("multipage.pdf");
    const { record, deduplicated } = await upload(workspaceId, "My CV.pdf", "multipage.pdf", "application/pdf");

    expect(deduplicated).toBe(false);
    expect(record.status).toBe("EXTRACTED");
    expect(record.pageCount).toBe(2);

    const row = await prisma!.upload.findUniqueOrThrow({ where: { id: record.id } });
    // Original filename is metadata; the storage key is server-generated.
    expect(row.filename).toBe("My CV.pdf");
    expect(row.storageKey).toMatch(new RegExp(`^cv-imports/${workspaceId}/[0-9a-f-]{36}\\.pdf$`));
    expect(row.storageKey).not.toContain("My CV");
    expect(row.workspaceId).toBe(workspaceId);
    expect(row.mimeType).toBe("application/pdf");
    expect(row.sizeBytes).toBe(bytes.length);
    expect(row.sha256).toHaveLength(64);

    // The original really is in storage, byte for byte.
    const stored = await storage.get(row.storageKey);
    expect(stored?.equals(bytes)).toBe(true);

    // Extracted text + metadata are persisted on the Upload row.
    expect(row.extractedText).toContain("Senior Engineer, Acme Research");
    expect(row.extractedText).toContain("MSc Computer Science");
    expect(row.extractedAt).toBeInstanceOf(Date);
    expect(row.parser).toBe("pdf-parse@2");
    expect(row.errorCode).toBeNull();
    const meta = row.extractionMeta as { characterCount: number };
    expect(meta.characterCount).toBe(row.extractedText!.length);
    expect(row.attemptCount).toBe(1);
  });

  it("extracts a DOCX including headings and tables (#17)", async () => {
    const { workspaceId } = await createTenant(prisma!, "docx");
    const { record } = await upload(workspaceId, "cv.docx", "cv.docx");
    expect(record.status).toBe("EXTRACTED");
    expect(record.pageCount).toBeNull();
    const text = await repo.getCvImportText(workspaceId, record.id);
    expect(text.ok && text.data?.text).toContain("## Experience");
    expect(text.ok && text.data?.text).toContain("Languages | Python, TypeScript");
  });

  it("marks a scanned PDF OCR_REQUIRED and stores no text (#10)", async () => {
    const { workspaceId } = await createTenant(prisma!, "scan");
    const { record } = await upload(workspaceId, "scan.pdf", "scanned.pdf");
    expect(record.status).toBe("OCR_REQUIRED");
    expect(record.errorCode).toBe("OCR_REQUIRED");
    expect(record.pageCount).toBe(2);
    const row = await prisma!.upload.findUniqueOrThrow({ where: { id: record.id } });
    expect(row.extractedText).toBeNull();
    // The original is still preserved for the future OCR step.
    expect((await storage.get(row.storageKey))?.length).toBeGreaterThan(1000);
  });

  it("never touches the Master CV (#9 completion criterion)", async () => {
    const { workspaceId, user } = await createTenant(prisma!, "master");
    const content = { skills: ["keep-me"], employment: [], education: [], research: [], certifications: [], languages: [], projects: [] };
    const master = await prisma!.masterCv.create({
      data: { workspaceId, contentJson: content, uploadedByUserId: user.id },
    });
    await prisma!.masterCvRevision.create({ data: { masterCvId: master.id, version: 1, contentJson: content } });

    await upload(workspaceId, "cv.pdf", "multipage.pdf");
    await upload(workspaceId, "cv.docx", "cv.docx");

    const after = await prisma!.masterCv.findUniqueOrThrow({ where: { id: master.id } });
    expect(after.contentJson).toEqual(content);
    expect(after.updatedAt.getTime()).toBe(master.updatedAt.getTime());
    expect(await prisma!.masterCvRevision.count({ where: { masterCvId: master.id } })).toBe(1);
  });
});
