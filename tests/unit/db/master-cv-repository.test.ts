import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { Prisma } from "@prisma/client";

// Repository mocks. `vi.hoisted` keeps the references available to the hoisted
// `vi.mock` factory.
const mocks = vi.hoisted(() => {
  const txRevisionCreate = vi.fn();
  const txMasterCvUpdate = vi.fn();
  const txMasterCvFindUniqueOrThrow = vi.fn();
  const txMasterCvRevisionFindFirst = vi.fn();
  const txQueryRaw = vi.fn();
  const masterCv = { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() };
  const masterCvRevision = { findFirst: vi.fn(), create: vi.fn(), findMany: vi.fn() };
  return {
    txRevisionCreate,
    txMasterCvUpdate,
    txMasterCvFindUniqueOrThrow,
    txMasterCvRevisionFindFirst,
    txQueryRaw,
    masterCv,
    masterCvRevision,
  };
});

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    masterCv: mocks.masterCv,
    masterCvRevision: mocks.masterCvRevision,
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        masterCv: { create: mocks.masterCv.create, update: mocks.txMasterCvUpdate, findUniqueOrThrow: mocks.txMasterCvFindUniqueOrThrow },
        masterCvRevision: {
          create: mocks.txRevisionCreate,
          findFirst: mocks.txMasterCvRevisionFindFirst,
        },
        $queryRaw: mocks.txQueryRaw,
      })
    ),
  },
}));

import {
  createMasterCv,
  updateMasterCv,
  getMasterCv,
  parseMasterCvContent,
  deepEqual,
  upsertMasterCv,
  computeCompleteness,
} from "@/lib/db/repositories/profile";
import { ERROR_CODES } from "@/lib/errors/error-codes";

const workspaceId = "ws_123";
const otherWorkspaceId = "ws_999";
const masterId = "mc_1";

const validContent = {
  skills: ["typescript"],
  employment: [{ title: "Engineer", company: "Acme" }],
  education: [{ degree: "BSc", institution: "Uni" }],
  research: [],
  certifications: [],
  languages: [],
  projects: [],
};

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("prisma error", {
    code,
    clientVersion: "test",
  });
}

function resetAll() {
  vi.resetAllMocks();
  mocks.txQueryRaw.mockResolvedValue([{ id: masterId }]);
  mocks.txMasterCvFindUniqueOrThrow.mockResolvedValue({
    id: masterId,
    workspaceId,
    isCurrent: true,
    contentJson: validContent,
    careerObjective: null,
    preferencesJson: {},
    completeness: 0,
    uploadedAt: new Date(),
    updatedAt: new Date(),
    uploadedByUserId: null,
  });
  mocks.txMasterCvRevisionFindFirst.mockResolvedValue({ version: 3 });
  mocks.txMasterCvUpdate.mockResolvedValue({ id: masterId });
  mocks.txRevisionCreate.mockResolvedValue({ id: "rev_4", masterCvId: masterId, version: 4 });
}

describe("parseMasterCvContent", () => {
  it("accepts a fully populated canonical snapshot", () => {
    const r = parseMasterCvContent(validContent);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.data.skills).toEqual(["typescript"]);
      expect(r.normalized.employment).toHaveLength(1);
    }
  });

  it("maps legacy experience/publications keys and preserves unknown keys", () => {
    const r = parseMasterCvContent({
      skills: ["a"],
      education: [],
      certifications: [],
      languages: [],
      projects: [],
      experience: [{ title: "Dev", company: "C" }],
      publications: [{ title: "p1" }],
      unknownCandidateField: { keep: true },
    });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.normalized.employment).toEqual([
        expect.objectContaining({ title: "Dev", company: "C" }),
      ]);
      expect(r.normalized.research).toEqual([expect.objectContaining({ title: "p1" })]);
      expect(r.normalized.unknownCandidateField).toEqual({ keep: true });
    }
  });

  it("preserves legacy string publications without transforming them", () => {
    const r = parseMasterCvContent({
      skills: ["a"],
      education: [],
      certifications: [],
      languages: [],
      projects: [],
      publications: ["p1", "p2"],
    }, { legacyRead: true });
    expect(r.ok).toBe(true);
    if (r.ok) {
      // The legacy string list is kept verbatim; it is not coerced into the
      // object-shaped research entries.
      expect(r.normalized.publications).toEqual(["p1", "p2"]);
      expect(r.normalized.research).toEqual([]);
    }
  });

  it("defaults missing sections when reading legacy stored content", () => {
    const r = parseMasterCvContent({ skills: ["a"] }, { legacyRead: true });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.normalized.employment).toEqual([]);
      expect(r.normalized.research).toEqual([]);
      expect(r.normalized.education).toEqual([]);
    }
  });

  it("rejects missing required sections on incoming content (no silent defaults)", () => {
    const r = parseMasterCvContent({ skills: ["a"] });
    expect(r.ok).toBe(false);
  });

  it("rejects wrong types rather than coercing them away", () => {
    const r = parseMasterCvContent({ ...validContent, skills: "not-an-array" });
    expect(r.ok).toBe(false);
  });

  it("rejects an empty-string skill", () => {
    const r = parseMasterCvContent({ ...validContent, skills: [""] });
    expect(r.ok).toBe(false);
  });
});

describe("deepEqual", () => {
  it("compares nested structures structurally", () => {
    expect(deepEqual({ a: [1, { b: 2 }] }, { a: [1, { b: 2 }] })).toBe(true);
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: 2 })).toBe(false);
    expect(deepEqual(null, undefined)).toBe(false);
  });
});

describe("computeCompleteness", () => {
  it("accepts legacy and canonical section names", () => {
    expect(computeCompleteness({ experience: [1], publications: [1] })).toBe(
      computeCompleteness({ employment: [1], research: [1] })
    );
  });
});

describe("createMasterCv", () => {
  beforeEach(resetAll);
  afterEach(() => vi.restoreAllMocks());

  it("creates the master and an initial revision atomically", async () => {
    mocks.masterCv.create.mockResolvedValue({ id: masterId, workspaceId });

    const result = await createMasterCv({ workspaceId, content: validContent });

    expect(result.ok).toBe(true);
    expect(mocks.masterCv.create).toHaveBeenCalled();
    expect(mocks.txRevisionCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ version: 1, note: "Initial master CV" }) })
    );
  });

  it("rejects invalid content before touching the database", async () => {
    const result = await createMasterCv({ workspaceId, content: { skills: [] } as never });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(mocks.masterCv.create).not.toHaveBeenCalled();
    expect(mocks.txRevisionCreate).not.toHaveBeenCalled();
  });

  it("surfaces a P2002 duplicate workspace as a validation error", async () => {
    mocks.masterCv.create.mockRejectedValue(prismaError("P2002"));
    const result = await createMasterCv({ workspaceId, content: validContent });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
  });
});

describe("updateMasterCv", () => {
  beforeEach(resetAll);
  afterEach(() => vi.restoreAllMocks());

  it("appends a new revision when content changes", async () => {
    mocks.masterCv.findFirst.mockResolvedValue({ id: masterId, contentJson: validContent });

    const result = await updateMasterCv({
      workspaceId,
      content: { ...validContent, skills: ["react"] },
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.changed).toBe(true);
      expect(result.data.revision?.version).toBe(4);
    }
    expect(mocks.txQueryRaw).toHaveBeenCalled();
    expect(mocks.txMasterCvUpdate).toHaveBeenCalled();
    expect(mocks.txRevisionCreate).toHaveBeenCalled();
  });

  it("does not create a revision when content is unchanged", async () => {
    mocks.masterCv.findFirst.mockResolvedValue({ id: masterId, contentJson: validContent });

    const result = await updateMasterCv({ workspaceId, content: validContent });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.changed).toBe(false);
      expect(result.data.revision).toBeNull();
    }
    expect(mocks.txMasterCvUpdate).not.toHaveBeenCalled();
    expect(mocks.txRevisionCreate).not.toHaveBeenCalled();
  });

  it("rejects invalid new content before writing", async () => {
    mocks.masterCv.findFirst.mockResolvedValue({ id: masterId, contentJson: validContent });

    const result = await updateMasterCv({ workspaceId, content: { skills: [] } as never });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(ERROR_CODES.VALIDATION_ERROR);
    expect(mocks.txMasterCvUpdate).not.toHaveBeenCalled();
  });

  it("returns NOT_FOUND when the workspace has no master CV", async () => {
    mocks.masterCv.findFirst.mockResolvedValue(null);

    const result = await updateMasterCv({ workspaceId, content: validContent });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(ERROR_CODES.NOT_FOUND);
  });

  it("is workspace-scoped: a different workspace is not found", async () => {
    mocks.masterCv.findFirst.mockResolvedValue(null);

    const result = await updateMasterCv({ workspaceId: otherWorkspaceId, content: validContent });

    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe(ERROR_CODES.NOT_FOUND);
    expect(mocks.masterCv.findFirst).toHaveBeenCalledWith({
      where: { workspaceId: otherWorkspaceId, isCurrent: true },
    });
  });
});

describe("getMasterCv / upsertMasterCv", () => {
  beforeEach(resetAll);
  afterEach(() => vi.restoreAllMocks());

  it("getMasterCv returns the current master for the workspace", async () => {
    mocks.masterCv.findFirst.mockResolvedValue({ id: masterId, workspaceId });
    const result = await getMasterCv(workspaceId);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data?.id).toBe(masterId);
    expect(mocks.masterCv.findFirst).toHaveBeenCalledWith({ where: { workspaceId, isCurrent: true } });
  });

  it("upsert creates when none exists", async () => {
    mocks.masterCv.findFirst.mockResolvedValue(null);
    mocks.masterCv.create.mockResolvedValue({ id: masterId, workspaceId });
    const result = await upsertMasterCv({ workspaceId, content: validContent });
    expect(result.ok).toBe(true);
    expect(mocks.masterCv.create).toHaveBeenCalled();
  });

  it("upsert updates when one exists", async () => {
    mocks.masterCv.findFirst.mockResolvedValue({ id: masterId, workspaceId, contentJson: validContent });
    const result = await upsertMasterCv({ workspaceId, content: { ...validContent, skills: ["x"] } });
    expect(result.ok).toBe(true);
    expect(mocks.txMasterCvUpdate).toHaveBeenCalled();
  });
});
