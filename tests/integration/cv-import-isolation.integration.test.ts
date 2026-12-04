import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

import { connectDb, createTenant, fixture, makeTempDir } from "./cv-import-helpers";

// ---------------------------------------------------------------------------
// Cross-workspace access (#7), against real session cookies and PostgreSQL.
// Workspace B must be unable to read, list, inspect text of, or retry
// workspace A's imports - and must learn nothing about their existence.
// ---------------------------------------------------------------------------

const prisma: PrismaClient | null = await connectDb();
const dbSuite = prisma ? describe : describe.skip;

type Handler = (req: Request, ctx?: { params: Promise<Record<string, string>> }) => Promise<Response>;
let importRoute: { GET: Handler; POST: Handler };
let idRoute: { GET: Handler };
let textRoute: { GET: Handler };
let retryRoute: { POST: Handler };
let tokenA: string;
let tokenB: string;
let wsB: string;
let importIdA: string;

const url = (p: string) => `http://localhost${p}`;
const cookie = (t: string) => ({ cookie: `lga_session=${t}` });
const withId = (id: string) => ({ params: Promise.resolve({ id }) });
interface Body {
  success: boolean;
  data?: { import: { id: string }; deduplicated: boolean; imports: unknown[]; text: string };
  error?: { code: string };
}
const json = async (res: Response) => (await res.json()) as Body;
const asUser = (t: string) => new Request(url("/x"), { headers: cookie(t) });

beforeAll(async () => {
  if (!prisma) return;
  vi.stubEnv("LGA_SESSION_SECRET", "y".repeat(40));
  vi.stubEnv("LGA_STORAGE_DRIVER", "fs");
  vi.stubEnv("LGA_UPLOAD_ROOT", await makeTempDir("lga-cv-iso-"));
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");

  importRoute = (await import("@/app/api/cv/import/route")) as unknown as typeof importRoute;
  idRoute = (await import("@/app/api/cv/import/[id]/route")) as unknown as typeof idRoute;
  textRoute = (await import("@/app/api/cv/import/[id]/text/route")) as unknown as typeof textRoute;
  retryRoute = (await import("@/app/api/cv/import/[id]/retry/route")) as unknown as typeof retryRoute;
  const { createSession } = await import("@/lib/auth/session");

  const a = await createTenant(prisma, "iso-a");
  const b = await createTenant(prisma, "iso-b");
  wsB = b.workspaceId;
  tokenA = (await createSession(a.user, a.workspaceId)).token;
  tokenB = (await createSession(b.user, b.workspaceId)).token;

  const form = new FormData();
  form.set("file", new File([new Uint8Array(fixture("multipage.pdf"))], "a.pdf", { type: "application/pdf" }));
  const res = await importRoute.POST(
    new Request(url("/api/cv/import"), { method: "POST", headers: cookie(tokenA), body: form })
  );
  importIdA = (await json(res)).data.import.id;
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await prisma?.$disconnect();
});

dbSuite("CV import workspace isolation (PostgreSQL)", () => {
  it("lets the owner read status and text", async () => {
    expect((await idRoute.GET(asUser(tokenA), withId(importIdA))).status).toBe(200);
    const text = await textRoute.GET(asUser(tokenA), withId(importIdA));
    expect(text.status).toBe(200);
    expect((await json(text)).data.text).toContain("Senior Engineer, Acme Research");
    expect(text.headers.get("cache-control")).toContain("no-store");
  });

  it("hides another workspace's import from status, text and retry with a plain 404", async () => {
    const get = await idRoute.GET(asUser(tokenB), withId(importIdA));
    const text = await textRoute.GET(asUser(tokenB), withId(importIdA));
    const retryReq = new Request(url("/x"), { method: "POST", headers: cookie(tokenB) });
    const retry = await retryRoute.POST(retryReq, withId(importIdA));
    for (const res of [get, text, retry]) {
      expect(res.status).toBe(404);
      expect((await json(res)).error?.code).toBe("NOT_FOUND");
    }
    // Indistinguishable from a genuinely missing id.
    expect((await idRoute.GET(asUser(tokenB), withId("does-not-exist"))).status).toBe(404);
  });

  it("does not list another workspace's imports", async () => {
    expect((await json(await importRoute.GET(asUser(tokenB)))).data.imports).toEqual([]);
    expect((await json(await importRoute.GET(asUser(tokenA)))).data.imports).toHaveLength(1);
  });

  it("does not let B's upload of identical bytes touch A's record", async () => {
    const before = await prisma!.upload.findUniqueOrThrow({ where: { id: importIdA } });
    const form = new FormData();
    form.set("file", new File([new Uint8Array(fixture("multipage.pdf"))], "same.pdf", { type: "application/pdf" }));
    const res = await importRoute.POST(new Request(url("/x"), { method: "POST", headers: cookie(tokenB), body: form }));
    const body = await json(res);
    expect(body.data.import.id).not.toBe(importIdA);
    expect(body.data.deduplicated).toBe(false);
    expect(await prisma!.upload.count({ where: { workspaceId: wsB } })).toBe(1);

    const after = await prisma!.upload.findUniqueOrThrow({ where: { id: importIdA } });
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
    expect(after.extractedText).toBe(before.extractedText);
  });

  it("scopes the repository itself, not just the routes", async () => {
    const repo = await import("@/lib/db/repositories/cv-import");
    const status = await repo.getCvImport(wsB, importIdA);
    expect(status.ok && status.data).toBeNull();
    const text = await repo.getCvImportText(wsB, importIdA);
    expect(text.ok && text.data).toBeNull();
    const claim = await repo.claimCvImportForProcessing(wsB, importIdA);
    expect(claim.ok && claim.data).toBeNull();
  });
});
