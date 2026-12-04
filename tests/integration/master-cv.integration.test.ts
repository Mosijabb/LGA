import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

// `server-only` throws outside a React Server Component; the repository under
// test imports it transitively. Stub it for this (server-side) test only.
vi.mock("server-only", () => ({}));

// ---------------------------------------------------------------------------
// PostgreSQL integration tests for the Master CV repository.
//
// These exercise real database guarantees: transactional atomicity (master +
// revision commit/rollback together), append-only revision immutability,
// concurrency-safe revision numbering (row lock), and cross-workspace
// isolation. They are skipped automatically when no reachable PostgreSQL is
// configured, so unit runs stay green without a database.
// ---------------------------------------------------------------------------

const connectionString = process.env.DATABASE_URL;

let prisma: PrismaClient | null = null;
let reachable = false;

async function tryConnect(): Promise<boolean> {
  if (!connectionString) return false;
  try {
    const candidate = new PrismaClient({ datasourceUrl: connectionString });
    await candidate.$queryRaw`SELECT 1`;
    prisma = candidate;
    return true;
  } catch {
    return false;
  }
}

reachable = await tryConnect();

const dbSuite = reachable ? describe : describe.skip;

const uniq = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

/** Narrow a Prisma JsonValue to a record for assertions. */
function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function makeWorkspace(): Promise<string> {
  return prisma!.workspace.create({ data: { name: uniq("mc-ws") } }).then((w) => w.id);
}

const validContent = () => ({
  skills: ["typescript", "postgres"],
  employment: [{ title: "Engineer", company: "Acme" }],
  education: [{ degree: "BSc", institution: "Uni" }],
  research: [],
  certifications: [],
  languages: [],
  projects: [],
});

// Import the repository lazily after env is available (module reads prisma client).
let api: typeof import("@/lib/db/repositories/profile");

beforeAll(async () => {
  if (!reachable) return;
  api = await import("@/lib/db/repositories/profile");
});

afterAll(async () => {
  await prisma?.$disconnect();
});

beforeEach(() => {
  if (!reachable) return;
});

dbSuite("Master CV repository (PostgreSQL)", () => {
  it("creates a master CV with an initial revision (v1)", async () => {
    const ws = await makeWorkspace();
    const result = await api.createMasterCv({ workspaceId: ws, content: validContent() });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("create failed");

    const master = result.data;
    const revisions = await prisma!.masterCvRevision.findMany({ where: { masterCvId: master.id } });
    expect(revisions).toHaveLength(1);
    expect(revisions[0]?.version).toBe(1);
    expect(revisions[0]?.contentJson).toEqual(master.contentJson);
  });

  it("updates the master and appends a new revision preserving prior content", async () => {
    const ws = await makeWorkspace();
    const created = await api.createMasterCv({ workspaceId: ws, content: validContent() });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const updated = await api.updateMasterCv({
      workspaceId: ws,
      content: { ...validContent(), skills: ["rust"] },
      note: "swap skills",
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.data.changed).toBe(true);
    expect(updated.data.revision?.version).toBe(2);

    const revisions = await prisma!.masterCvRevision.findMany({
      where: { masterCvId: created.data.id },
      orderBy: { version: "asc" },
    });
    expect(revisions).toHaveLength(2);
    // v1 preserved the original skills; v2 has the new ones.
    expect(asRecord(revisions[0]!.contentJson).skills).toEqual(["typescript", "postgres"]);
    expect(asRecord(revisions[1]!.contentJson).skills).toEqual(["rust"]);
    expect(revisions[1]!.note).toBe("swap skills");
  });

  it("does not create a revision when content is unchanged", async () => {
    const ws = await makeWorkspace();
    const created = await api.createMasterCv({ workspaceId: ws, content: validContent() });
    if (!created.ok) throw new Error("create failed");

    const updated = await api.updateMasterCv({ workspaceId: ws, content: validContent() });
    expect(updated.ok).toBe(true);
    if (updated.ok) {
      expect(updated.data.changed).toBe(false);
      expect(updated.data.revision).toBeNull();
    }
    const revisions = await prisma!.masterCvRevision.findMany({ where: { masterCvId: created.data.id } });
    expect(revisions).toHaveLength(1);
  });

  it("lists and retrieves revisions scoped to the workspace", async () => {
    const ws = await makeWorkspace();
    const created = await api.createMasterCv({ workspaceId: ws, content: validContent() });
    if (!created.ok) throw new Error("create failed");
    await api.updateMasterCv({ workspaceId: ws, content: { ...validContent(), skills: ["zig"] } });

    const list = await api.listMasterCvRevisions(ws);
    expect(list.ok).toBe(true);
    if (list.ok) {
      expect(list.data.map((r) => r.version)).toEqual([2, 1]);
    }

    const first = list.ok ? list.data[0] : null;
    expect(first).toBeDefined();
    const one = await api.getMasterCvRevision(ws, first!.id);
    expect(one.ok).toBe(true);
    if (one.ok) expect(one.data?.version).toBe(2);
  });

  it("rejects invalid content on update and rolls back any partial writes", async () => {
    const ws = await makeWorkspace();
    const created = await api.createMasterCv({ workspaceId: ws, content: validContent() });
    if (!created.ok) throw new Error("create failed");

    const before = await prisma!.masterCv.findUniqueOrThrow({ where: { id: created.data.id } });
    const bad = await api.updateMasterCv({ workspaceId: ws, content: { skills: [] } as never });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error.code).toBe("VALIDATION_ERROR");

    const after = await prisma!.masterCv.findUniqueOrThrow({ where: { id: created.data.id } });
    expect(after.contentJson).toEqual(before.contentJson);
    expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
    const revisions = await prisma!.masterCvRevision.findMany({ where: { masterCvId: created.data.id } });
    expect(revisions).toHaveLength(1);
  });

  it("is isolated across workspaces: no cross-workspace reads or updates", async () => {
    const wsA = await makeWorkspace();
    const wsB = await makeWorkspace();
    const createdA = await api.createMasterCv({ workspaceId: wsA, content: validContent() });
    if (!createdA.ok) throw new Error("create failed");

    // B cannot read A's master.
    const getB = await api.getMasterCv(wsB);
    expect(getB.ok && getB.data).toBeNull();

    // B cannot update A's master (B has none -> NOT_FOUND).
    const updB = await api.updateMasterCv({ workspaceId: wsB, content: { ...validContent(), skills: ["b"] } });
    expect(updB.ok).toBe(false);

    // A can still update its own.
    const updA = await api.updateMasterCv({ workspaceId: wsA, content: { ...validContent(), skills: ["a"] } });
    expect(updA.ok).toBe(true);

    // Revisions of A are not visible to B.
    const listA = await api.listMasterCvRevisions(wsA);
    const revA = listA.ok ? listA.data[0] : null;
    expect(revA).toBeDefined();
    const getAsB = await api.getMasterCvRevision(wsB, revA!.id);
    expect(getAsB.ok && getAsB.data).toBeNull();

    // Creating in A twice fails (one master per workspace).
    const dup = await api.createMasterCv({ workspaceId: wsA, content: validContent() });
    expect(dup.ok).toBe(false);
  });

  it("returns NOT_FOUND when updating a workspace with no master CV", async () => {
    const ws = await makeWorkspace();
    const result = await api.updateMasterCv({ workspaceId: ws, content: validContent() });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("NOT_FOUND");
  });

  it("returns VALIDATION_ERROR for invalid content on create", async () => {
    const ws = await makeWorkspace();
    const result = await api.createMasterCv({ workspaceId: ws, content: { skills: [] } as never });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe("VALIDATION_ERROR");
  });

  it("enforces concurrency-safe revision numbering under parallel updates", async () => {
    const ws = await makeWorkspace();
    const created = await api.createMasterCv({ workspaceId: ws, content: validContent() });
    if (!created.ok) throw new Error("create failed");

    // Fire several concurrent updates; each must succeed and produce a unique,
    // gap-free version (1 is the initial revision).
    const parallel = 6;
    const updates = Array.from({ length: parallel }, (_, i) =>
      api.updateMasterCv({ workspaceId: ws, content: { ...validContent(), skills: [`s${i}`] }, note: `c${i}` })
    );
    const results = await Promise.all(updates);
    for (const r of results) expect(r.ok).toBe(true);

    const revisions = await prisma!.masterCvRevision.findMany({
      where: { masterCvId: created.data.id },
      orderBy: { version: "asc" },
    });
    const versions = revisions.map((r) => r.version);
    expect(new Set(versions).size).toBe(versions.length); // unique
    expect(versions[0]).toBe(1);
    // Total revisions = 1 initial + parallel updates, no lost/duplicate numbers.
    expect(versions).toHaveLength(1 + parallel);
    expect([...versions].sort((a, b) => a - b)).toEqual(
      Array.from({ length: 1 + parallel }, (_, i) => i + 1)
    );
  });

  it("keeps revisions immutable through the repository API", async () => {
    const ws = await makeWorkspace();
    const created = await api.createMasterCv({ workspaceId: ws, content: validContent() });
    if (!created.ok) throw new Error("create failed");
    const rev = (await api.listMasterCvRevisions(ws)).ok ? (await api.listMasterCvRevisions(ws)).data![0] : null;
    expect(rev).toBeDefined();
    if (!rev) return;

    // There is no update/delete revision operation exposed. Verify the stored
    // revision still holds the original content after subsequent updates.
    await api.updateMasterCv({ workspaceId: ws, content: { ...validContent(), skills: ["changed"] } });
    const fetched = await api.getMasterCvRevision(ws, rev.id);
    expect(fetched.ok).toBe(true);
    if (fetched.ok) {
      expect(asRecord(fetched.data!.contentJson).skills).toEqual(["typescript", "postgres"]);
    }
    expect(rev.version).toBe(1);
  });
});
