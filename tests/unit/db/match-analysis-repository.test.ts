import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    matchAnalysis: {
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
  upsertMatchAnalysis,
  getMatchAnalysisByJob,
  listMatchAnalyses,
  deleteMatchAnalysis,
} from "@/lib/db/repositories/match-analysis";

const workspaceId = "ws_123";
const jobId = "job_789";
const ma = prisma.matchAnalysis;

function resetAll() {
  vi.resetAllMocks();
}

describe("MatchAnalysis repository", () => {
  beforeEach(() => resetAll());
  afterEach(() => vi.restoreAllMocks());

  it("lists match analyses for a workspace", async () => {
    const rows = [{ id: "ma_1", workspaceId, jobId, score: 85 }];
    ma.findMany.mockResolvedValue(rows);

    const result = await listMatchAnalyses(workspaceId);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(rows);
    expect(ma.findMany).toHaveBeenCalledWith({
      where: { workspaceId },
      orderBy: { score: "desc" },
    });
  });

  it("gets match analysis by job", async () => {
    const row = { id: "ma_1", workspaceId, jobId, score: 85 };
    ma.findFirst.mockResolvedValue(row);

    const result = await getMatchAnalysisByJob(workspaceId, jobId);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(row);
    expect(ma.findFirst).toHaveBeenCalledWith({
      where: { workspaceId, jobId },
    });
  });

  it("creates a new match analysis", async () => {
    ma.findFirst.mockResolvedValue(null);
    const created = { id: "ma_1", workspaceId, jobId, score: 85 };
    ma.create.mockResolvedValue(created);

    const result = await upsertMatchAnalysis({
      workspaceId,
      jobId,
      score: 85,
      band: "GOOD",
      breakdownJson: { skills: 80 },
      evidenceJson: {},
      matchedJson: {},
      missingJson: {},
      concernsJson: {},
      reasonsJson: {},
      weightsJson: { skills: 0.3 },
    });

    expect(result.ok).toBe(true);
    expect(ma.create).toHaveBeenCalled();
  });

  it("updates existing match analysis by job (upsert)", async () => {
    const existing = { id: "ma_1", workspaceId, jobId, score: 50 };
    ma.findFirst.mockResolvedValue(existing);
    const updated = { id: "ma_1", ...existing, score: 90 };
    ma.update.mockResolvedValue(updated);

    const result = await upsertMatchAnalysis({
      workspaceId,
      jobId,
      score: 90,
      band: "STRONG",
      breakdownJson: { skills: 90 },
      evidenceJson: {},
      matchedJson: {},
      missingJson: {},
      concernsJson: {},
      reasonsJson: {},
      weightsJson: { skills: 0.3 },
    });

    expect(result.ok).toBe(true);
    expect(ma.update).toHaveBeenCalled();
    expect(ma.create).not.toHaveBeenCalled();
  });

  it("deletes a match analysis", async () => {
    ma.delete.mockResolvedValue({ id: "ma_1" });

    const result = await deleteMatchAnalysis(workspaceId, "ma_1");

    expect(result.ok).toBe(true);
    expect(ma.delete).toHaveBeenCalledWith({
      where: { workspaceId, id: "ma_1" },
    });
  });
});