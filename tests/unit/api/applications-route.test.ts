import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(() => Promise.resolve({ workspaceId: "ws_1", user: { id: "u1" }, sessionId: "s1" })),
}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/db/repositories/applications", () => ({
  createApplication: vi.fn(),
  updateApplicationStatus: vi.fn(),
  listApplications: vi.fn(() => Promise.resolve([])),
}));

import { NextRequest } from "next/server";

import { GET } from "@/app/api/applications/route";
import { listApplications } from "@/lib/db/repositories/applications";

describe("GET /api/applications", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects an unknown status with 400 instead of passing it to the database", async () => {
    const res = await GET(new NextRequest("http://localhost/api/applications?status=DROP"), {});
    expect(res.status).toBe(400);
    expect(vi.mocked(listApplications)).not.toHaveBeenCalled();
  });

  it("filters by a valid status within the session's workspace", async () => {
    const res = await GET(new NextRequest("http://localhost/api/applications?status=APPLIED&q=acme"), {});
    expect(res.status).toBe(200);
    expect(vi.mocked(listApplications)).toHaveBeenCalledWith("ws_1", { status: "APPLIED", search: "acme" });
  });
});
