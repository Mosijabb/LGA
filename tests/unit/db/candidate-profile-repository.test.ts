import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    candidateProfile: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

import { prisma } from "@/lib/db/prisma";
import {
  upsertCandidateProfile,
  getCandidateProfile,
  listCandidateProfiles,
  deleteCandidateProfile,
} from "@/lib/db/repositories/candidate-profile";

const workspaceId = "ws_123";
const masterCvId = "cv_1";
const cp = prisma.candidateProfile;

function resetAll() {
  vi.resetAllMocks();
}

describe("CandidateProfile repository", () => {
  beforeEach(() => resetAll());
  afterEach(() => vi.restoreAllMocks());

  it("upserts a new candidate profile", async () => {
    cp.findFirst.mockResolvedValue(null);
    const created = { id: "cp_1", workspaceId, masterCvId };
    cp.create.mockResolvedValue(created);

    const result = await upsertCandidateProfile({
      workspaceId,
      masterCvId,
      profileJson: { skills: ["python"] },
      skillsJson: { skills: ["python"] },
    });

    expect(result.ok).toBe(true);
    expect(cp.create).toHaveBeenCalled();
  });

  it("updates existing candidate profile", async () => {
    const existing = { id: "cp_1", workspaceId, masterCvId };
    cp.findFirst.mockResolvedValue(existing);
    const updated = { id: "cp_1", ...existing, profileJson: { skills: ["ts"] } };
    cp.update.mockResolvedValue(updated);

    const result = await upsertCandidateProfile({
      workspaceId,
      masterCvId,
      profileJson: { skills: ["ts"] },
    });

    expect(result.ok).toBe(true);
    expect(cp.update).toHaveBeenCalled();
    expect(cp.create).not.toHaveBeenCalled();
  });

  it("gets candidate profile by workspace+masterCV", async () => {
    const row = { id: "cp_1", workspaceId, masterCvId };
    cp.findFirst.mockResolvedValue(row);

    const result = await getCandidateProfile(workspaceId, masterCvId);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(row);
    expect(cp.findFirst).toHaveBeenCalledWith({
      where: { workspaceId, masterCvId },
    });
  });

  it("lists candidate profiles for a workspace", async () => {
    const rows = [{ id: "cp_1", workspaceId, masterCvId }];
    cp.findMany.mockResolvedValue(rows);

    const result = await listCandidateProfiles(workspaceId);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(rows);
    expect(cp.findMany).toHaveBeenCalledWith({
      where: { workspaceId },
      orderBy: { updatedAt: "desc" },
    });
  });

  it("deletes a candidate profile", async () => {
    cp.delete.mockResolvedValue({ id: "cp_1" });

    const result = await deleteCandidateProfile(workspaceId, "cp_1");

    expect(result.ok).toBe(true);
    expect(cp.delete).toHaveBeenCalledWith({
      where: { workspaceId, id: "cp_1" },
    });
  });
});