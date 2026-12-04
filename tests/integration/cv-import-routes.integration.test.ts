import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

import { connectDb, createTenant, fixture, makeTempDir } from "./cv-import-helpers";

// ---------------------------------------------------------------------------
// Route-level tests of the upload contract and authentication, exercised through
// the real route handlers, real session cookies and a real PostgreSQL database
// with the filesystem storage driver.
// ---------------------------------------------------------------------------

const prisma: PrismaClient | null = await connectDb();
const dbSuite = prisma ? describe : describe.skip;

type Handler = (req: Request, ctx?: { params: Promise<Record<string, string>> }) => Promise<Response>;
let importRoute: { GET: Handler; POST: Handler };
let idRoute: { GET: Handler };
let textRoute: { GET: Handler };
let retryRoute: { POST: Handler };
let token: string;

beforeAll(async () => {
  if (!prisma) return;
  vi.stubEnv("LGA_SESSION_SECRET", "x".repeat(40));
  vi.stubEnv("LGA_STORAGE_DRIVER", "fs");
  vi.stubEnv("LGA_UPLOAD_ROOT", await makeTempDir("lga-cv-routes-"));
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");

  importRoute = (await import("@/app/api/cv/import/route")) as unknown as typeof importRoute;
  idRoute = (await import("@/app/api/cv/import/[id]/route")) as unknown as typeof idRoute;
  textRoute = (await import("@/app/api/cv/import/[id]/text/route")) as unknown as typeof textRoute;
  retryRoute = (await import("@/app/api/cv/import/[id]/retry/route")) as unknown as typeof retryRoute;
  const { createSession } = await import("@/lib/auth/session");

  const tenant = await createTenant(prisma, "route");
  token = (await createSession(tenant.user, tenant.workspaceId)).token;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma?.$disconnect();
});

const DOCX_MIME = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const url = (p: string) => `http://localhost${p}`;
const cookie = (t?: string): Record<string, string> => (t ? { cookie: `lga_session=${t}` } : {});
const withId = (id: string) => ({ params: Promise.resolve({ id }) });

function formRequest(t: string | undefined, form: FormData) {
  return new Request(url("/api/cv/import"), { method: "POST", headers: cookie(t), body: form });
}

function uploadRequest(t: string | undefined, file: string, name: string, type = "") {
  const form = new FormData();
  form.set("file", new File([new Uint8Array(fixture(file))], name, { type }));
  return formRequest(t, form);
}

interface Body {
  success: boolean;
  data?: { import: { status: string; pageCount: number | null; mimeType: string } };
  error?: { code: string; message: string };
}

async function json(res: Response) {
  return (await res.json()) as Body;
}

dbSuite("CV import routes: upload contract (PostgreSQL)", () => {
  it("accepts a valid PDF and returns status without text or storage details (#1)", async () => {
    const res = await importRoute.POST(uploadRequest(token, "multipage.pdf", "cv.pdf", "application/pdf"));
    expect(res.status).toBe(201);
    const body = await json(res);
    expect(body.data.import).toMatchObject({ status: "EXTRACTED", pageCount: 2, mimeType: "application/pdf" });
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain("storageKey");
    expect(serialized).not.toContain("cv-imports/");
    expect(serialized).not.toContain("Senior Engineer"); // text only via /text
  });

  it("accepts a valid DOCX (#2)", async () => {
    const res = await importRoute.POST(uploadRequest(token, "cv.docx", "cv.docx", DOCX_MIME));
    expect(res.status).toBe(201);
    expect((await json(res)).data.import.status).toBe("EXTRACTED");
  });

  it("rejects unsupported, mismatched, oversized and malformed uploads clearly (#3, #4, #5)", async () => {
    const txt = new FormData();
    txt.set("file", new File(["hello"], "cv.txt", { type: "text/plain" }));
    const r1 = await importRoute.POST(formRequest(token, txt));
    expect(r1.status).toBe(400);
    expect((await json(r1)).error?.message).toMatch(/Unsupported file type/);

    expect((await importRoute.POST(uploadRequest(token, "cv.docx", "cv.pdf", "application/pdf"))).status).toBe(400);

    const big = new FormData();
    big.set("file", new File([new Uint8Array(11 * 1024 * 1024)], "big.pdf", { type: "application/pdf" }));
    const r3 = await importRoute.POST(formRequest(token, big));
    expect(r3.status).toBe(413);
    expect((await json(r3)).error?.code).toBe("PAYLOAD_TOO_LARGE");

    expect((await importRoute.POST(formRequest(token, new FormData()))).status).toBe(400);
    const notMultipart = new Request(url("/api/cv/import"), {
      method: "POST",
      headers: { ...cookie(token), "content-type": "application/json" },
      body: "{}",
    });
    expect((await importRoute.POST(notMultipart)).status).toBe(400);
  });

  it("blocks unauthenticated access to every endpoint (#6)", async () => {
    // Open-access mode (the default) serves anonymous requests from a shared
    // workspace, so the 401 boundary only exists when that fallback is disabled.
    const previous = process.env.LGA_SHARED_WORKSPACE;
    process.env.LGA_SHARED_WORKSPACE = "false";
    try {
      expect((await importRoute.POST(uploadRequest(undefined, "multipage.pdf", "cv.pdf"))).status).toBe(401);
      expect((await importRoute.GET(new Request(url("/api/cv/import")))).status).toBe(401);
      expect((await idRoute.GET(new Request(url("/x")), withId("x"))).status).toBe(401);
      expect((await textRoute.GET(new Request(url("/x")), withId("x"))).status).toBe(401);
      expect((await retryRoute.POST(new Request(url("/x"), { method: "POST" }), withId("x"))).status).toBe(401);
      // A garbage cookie is not a session either.
      expect((await importRoute.GET(new Request(url("/x"), { headers: cookie("not-a-token") }))).status).toBe(401);
    } finally {
      if (previous === undefined) delete process.env.LGA_SHARED_WORKSPACE;
      else process.env.LGA_SHARED_WORKSPACE = previous;
    }
  });
});
