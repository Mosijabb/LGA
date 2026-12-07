import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(async () => ({ workspaceId: "ws_1", user: { id: "u1" }, sessionId: "s1" })),
}));
vi.mock("@/lib/agent/runtime", () => ({
  MIN_RECOVERY_AGE_MS: 5 * 60 * 1000,
  recoverStuckExecutions: vi.fn(async () => [{ id: "e1", task: "match" }]),
}));

import { NextRequest } from "next/server";

import { POST } from "@/app/api/agent/recover/route";
import { recoverStuckExecutions } from "@/lib/agent/runtime";

const call = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/agent/recover", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    })
  );

describe("POST /api/agent/recover", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects an age below the 5-minute minimum with 400", async () => {
    const res = await call({ olderThanMs: 1 });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(vi.mocked(recoverStuckExecutions)).not.toHaveBeenCalled();
  });

  it("recovers only the caller's workspace with the default age", async () => {
    const res = await call({});
    expect(res.status).toBe(200);
    expect(vi.mocked(recoverStuckExecutions)).toHaveBeenCalledWith({ workspaceId: "ws_1", olderThanMs: undefined });
    const body = await res.json();
    expect(body.data.count).toBe(1);
  });
});
