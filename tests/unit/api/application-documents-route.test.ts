import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(() =>
    Promise.resolve({ workspaceId: "ws_1", user: { id: "u1", email: "jane@example.com", name: "Jane Doe" }, sessionId: "s1" })
  ),
}));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    applicationDocument: { findFirst: vi.fn(), create: vi.fn() },
    $transaction: vi.fn(),
  },
}));
vi.mock("@/lib/db/repositories/profile", () => ({
  getMasterCvContent: vi.fn(),
}));

import { NextRequest } from "next/server";
import { PDFDocument } from "pdf-lib";

import { GET as download } from "@/app/api/applications/[id]/documents/[docId]/download/route";
import { GET as getDocument, PATCH } from "@/app/api/applications/[id]/documents/[docId]/route";
import { prisma } from "@/lib/db/prisma";
import { getMasterCvContent } from "@/lib/db/repositories/profile";

const params = { params: Promise.resolve({ id: "app_1", docId: "doc_1" }) };
const job = { title: "Formulation Scientist", company: "Acme", location: "Göteborg" };
const storedDoc = {
  id: "doc_1",
  applicationId: "app_1",
  workspaceId: "ws_1",
  kind: "COVER_LETTER",
  version: 2,
  title: "Cover letter — Formulation Scientist at Acme",
  format: "markdown",
  content: "Dear Hiring Manager,\n\nI am writing to apply for the Formulation Scientist role at Acme.\n\nSincerely,\n\nJane Doe",
  updatedAt: new Date("2026-12-07T10:00:00Z"),
  application: { job },
};

function masterCv(content: Record<string, unknown>) {
  return { ok: true as const, data: { masterCv: {}, content, normalized: content } };
}

describe("GET /api/applications/[id]/documents/[docId]/download", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.applicationDocument.findFirst).mockResolvedValue(storedDoc as never);
  });

  it("serves Markdown by default", async () => {
    const res = await download(new NextRequest("http://localhost/x"), params);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/markdown; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="cover-letter-formulation-scientist-at-acme-v2.md"');
    expect(await res.text()).toBe(storedDoc.content);
  });

  it("renders a PDF with ?format=pdf", async () => {
    const res = await download(new NextRequest("http://localhost/x?format=pdf"), params);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toBe('attachment; filename="cover-letter-formulation-scientist-at-acme-v2.pdf"');
    const pdf = await PDFDocument.load(new Uint8Array(await res.arrayBuffer()));
    expect(pdf.getPageCount()).toBe(1);
    expect(pdf.getTitle()).toBe(storedDoc.title);
    expect(pdf.getAuthor()).toBe("Jane Doe");
  });

  it("rejects an unknown format", async () => {
    const res = await download(new NextRequest("http://localhost/x?format=docx"), params);
    expect(res.status).toBe(400);
    expect(vi.mocked(prisma.applicationDocument.findFirst)).not.toHaveBeenCalled();
  });

  it("scopes the lookup to the session's workspace and 404s otherwise", async () => {
    vi.mocked(prisma.applicationDocument.findFirst).mockResolvedValue(null);
    const res = await download(new NextRequest("http://localhost/x?format=pdf"), params);
    expect(res.status).toBe(404);
    expect(vi.mocked(prisma.applicationDocument.findFirst)).toHaveBeenCalledWith({
      where: { id: "doc_1", applicationId: "app_1", workspaceId: "ws_1" },
    });
  });
});

describe("/api/applications/[id]/documents/[docId] document checks", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(prisma.applicationDocument.findFirst).mockResolvedValue(storedDoc as never);
    vi.mocked(getMasterCvContent).mockResolvedValue(
      masterCv({ employment: [], education: [], skills: ["Formulation"], research: [], certifications: [], languages: [], projects: [] }) as never
    );
  });

  it("GET includes passing checks for a clean letter", async () => {
    const res = await getDocument(new NextRequest("http://localhost/x"), params);
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(body.data.document.checks).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it("PATCH returns checks for the new version", async () => {
    const edited = `${storedDoc.content}\n\nI am the ideal candidate. Call me on +46 70 999 99 99.`;
    vi.mocked(prisma.$transaction).mockImplementation((async (fn: (tx: unknown) => unknown) =>
      fn({
        applicationDocument: {
          findFirst: vi.fn().mockResolvedValue({ version: 2 }),
          create: vi.fn().mockResolvedValue({ ...storedDoc, id: "doc_2", version: 3, content: edited }),
        },
      })) as never);

    const res = await PATCH(
      new NextRequest("http://localhost/x", { method: "PATCH", body: JSON.stringify({ content: edited }) }),
      params
    );
    const body = await res.json();
    expect(res.status).toBe(201);
    expect(body.data.document.checks.ok).toBe(false);
    expect(body.data.document.checks.errors).toEqual([
      "Phone number not in your Master CV: +46 70 999 99 99",
      'Prohibited phrase: "ideal candidate"',
    ]);
  });

  it("warns instead of fact-checking when there is no Master CV", async () => {
    vi.mocked(getMasterCvContent).mockResolvedValue({ ok: true, data: null } as never);
    const res = await getDocument(new NextRequest("http://localhost/x"), params);
    const body = await res.json();
    expect(body.data.document.checks).toEqual({ ok: true, errors: [], warnings: ["No Master CV to check facts against."] });
  });
});
