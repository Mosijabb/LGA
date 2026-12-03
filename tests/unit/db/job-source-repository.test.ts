import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

import { Prisma } from "@prisma/client";

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    jobSource: {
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
  createJobSource,
  getJobSource,
  listJobSources,
  updateJobSource,
  deleteJobSource,
  type CreateJobSourceInput,
} from "@/lib/db/repositories/job-source";
import { ERROR_CODES } from "@/lib/errors/error-codes";

const workspaceId = "ws_123";
const sourceId = "src_456";
const ms = prisma.jobSource;

function prismaError(code: string) {
  return new Prisma.PrismaClientKnownRequestError("prisma error", {
    code,
    clientVersion: "test",
  });
}

function resetAll() {
  vi.resetAllMocks();
}

describe("JobSource repository", () => {
  beforeEach(() => resetAll());
  afterEach(() => vi.restoreAllMocks());

  it("lists job sources for a workspace", async () => {
    const rows = [{ id: sourceId, workspaceId, kind: "greenhouse", name: "Test" }];
    ms.findMany.mockResolvedValue(rows);

    const result = await listJobSources({ workspaceId });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data).toEqual(rows);
      expect(ms.findMany).toHaveBeenCalledWith({
        where: { workspaceId },
        orderBy: { createdAt: "desc" },
      });
    }
  });

  it("filters by enabled status", async () => {
    ms.findMany.mockResolvedValue([]);

    await listJobSources({ workspaceId, enabled: true });

    expect(ms.findMany).toHaveBeenCalledWith({
      where: { workspaceId, enabled: true },
      orderBy: { createdAt: "desc" },
    });
  });

  it("gets a single job source", async () => {
    const row = { id: sourceId, workspaceId, kind: "greenhouse", name: "Test" };
    ms.findFirst.mockResolvedValue(row);

    const result = await getJobSource(workspaceId, sourceId);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toEqual(row);
  });

  it("returns null when job source not found", async () => {
    ms.findFirst.mockResolvedValue(null);

    const result = await getJobSource(workspaceId, "missing");

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data).toBeNull();
  });

  it("creates a job source", async () => {
    const input: CreateJobSourceInput = {
      workspaceId,
      kind: "greenhouse",
      name: "My Board",
      config: { board: "acme" },
      enabled: true,
    };
    const created = { id: sourceId, ...input };
    ms.create.mockResolvedValue(created);

    const result = await createJobSource(input);

    expect(result.ok).toBe(true);
    expect(ms.create).toHaveBeenCalledWith({
      data: {
        workspaceId,
        kind: "greenhouse",
        name: "My Board",
        config: { board: "acme" },
        enabled: true,
        cursor: null,
      },
    });
  });

  it("updates a job source", async () => {
    const updated = { id: sourceId, workspaceId, name: "Updated", kind: "greenhouse" };
    ms.update.mockResolvedValue(updated);

    const result = await updateJobSource(workspaceId, sourceId, { name: "Updated" });

    expect(result.ok).toBe(true);
    expect(ms.update).toHaveBeenCalledWith({
      where: { workspaceId, id: sourceId },
      data: { name: "Updated" },
    });
  });

  it("deletes a job source", async () => {
    ms.delete.mockResolvedValue({ id: sourceId });

    const result = await deleteJobSource(workspaceId, sourceId);

    expect(result.ok).toBe(true);
    expect(ms.delete).toHaveBeenCalledWith({
      where: { workspaceId, id: sourceId },
    });
  });

  it("normalizes P2025 to NOT_FOUND", async () => {
    ms.findFirst.mockRejectedValue(prismaError("P2025"));

    const result = await getJobSource(workspaceId, "missing");

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe(ERROR_CODES.NOT_FOUND);
    }
  });
});