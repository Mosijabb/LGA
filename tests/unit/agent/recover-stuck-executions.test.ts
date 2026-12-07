import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Security regression: recovering "stuck" executions must only touch the
 * caller's workspace. Before the fix, POST /api/agent/recover failed (and
 * returned the ids/tasks of) PENDING/RUNNING executions in every workspace.
 */
vi.mock("@/lib/db/prisma", () => ({
  prisma: { agentExecution: { findMany: vi.fn() } },
}));
vi.mock("@/lib/db/repositories/executions", () => ({
  createExecution: vi.fn(),
  createAttempt: vi.fn(),
  updateAttempt: vi.fn(),
  finalizeExecution: vi.fn(() => Promise.resolve()),
  findExecutionById: vi.fn(),
  listAttemptsByExecution: vi.fn(),
}));
vi.mock("@/lib/db/repositories/audit", () => ({ recordAudit: vi.fn(() => Promise.resolve()) }));
vi.mock("@/lib/db/repositories/agent-runs", () => ({ createAgentRun: vi.fn() }));
vi.mock("@/lib/ai/ai-execute", () => ({ executeStructured: vi.fn() }));
vi.mock("@/lib/model-router/resolve", () => ({ resolveModelForTask: vi.fn() }));

import { prisma } from "@/lib/db/prisma";
import { finalizeExecution } from "@/lib/db/repositories/executions";
import { MIN_RECOVERY_AGE_MS, recoverStuckExecutions } from "@/lib/agent/runtime";

const findMany = vi.mocked(prisma.agentExecution.findMany);

describe("recoverStuckExecutions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("only queries the given workspace's executions", async () => {
    findMany.mockResolvedValue([
      { id: "exec_1", workspaceId: "ws_a", task: "match", status: "RUNNING" },
    ] as never);

    const recovered = await recoverStuckExecutions({ workspaceId: "ws_a", olderThanMs: 1 });

    expect(findMany).toHaveBeenCalledTimes(1);
    const where = (findMany.mock.calls[0]?.[0] as { where: Record<string, unknown> }).where;
    expect(where.workspaceId).toBe("ws_a");
    expect(recovered).toEqual([{ id: "exec_1", task: "match" }]);
    expect(vi.mocked(finalizeExecution)).toHaveBeenCalledWith("exec_1", expect.objectContaining({ status: "FAILED" }));
  });

  it("never recovers executions younger than the minimum age, even when asked to", async () => {
    findMany.mockResolvedValue([] as never);
    const before = Date.now();

    await recoverStuckExecutions({ workspaceId: "ws_a", olderThanMs: 1 });

    const where = (findMany.mock.calls[0]?.[0] as { where: { startedAt: { lt: Date } } }).where;
    // The cutoff is at least MIN_RECOVERY_AGE_MS in the past, not 1 ms.
    expect(where.startedAt.lt.getTime()).toBeLessThanOrEqual(before - MIN_RECOVERY_AGE_MS + 5);
  });

  it("keeps a longer caller-supplied age", async () => {
    findMany.mockResolvedValue([] as never);
    const before = Date.now();
    await recoverStuckExecutions({ workspaceId: "ws_a", olderThanMs: 60 * 60 * 1000 });
    const where = (findMany.mock.calls[0]?.[0] as { where: { startedAt: { lt: Date } } }).where;
    expect(where.startedAt.lt.getTime()).toBeLessThanOrEqual(before - 60 * 60 * 1000 + 5);
  });
});
