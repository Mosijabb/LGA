import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Regression tests for two response bugs found in the API review:
 *  - /api/attention, /api/automation/status and /api/activity passed the error
 *    *message* (a string) to handleRouteError, so "please sign in" became a 500.
 *  - /api/auth/me wrapped `ok()` (already a Response) in NextResponse.json(),
 *    which serialized the Response object as `{}`.
 */
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/workspace/context", () => ({ getWorkspaceContext: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));

import { AppError } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";
import { getWorkspaceContext } from "@/lib/workspace/context";
import { GET as attentionGET } from "@/app/api/attention/route";
import { GET as automationGET } from "@/app/api/automation/status/route";
import { GET as activityGET } from "@/app/api/activity/route";
import { GET as meGET } from "@/app/api/auth/me/route";

const mockContext = vi.mocked(getWorkspaceContext);
const unauthenticated = () => new AppError({ code: ERROR_CODES.UNAUTHENTICATED, message: "Please sign in to continue." });

describe("workspace-scoped GET routes without a session", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockContext.mockRejectedValue(unauthenticated());
  });

  it.each([
    ["/api/attention", () => attentionGET()],
    ["/api/automation/status", () => automationGET()],
    ["/api/activity", () => activityGET(new Request("http://localhost/api/activity"))],
  ])("%s answers 401 UNAUTHENTICATED, not 500", async (_name, call) => {
    const res = await call();
    expect(res.status).toBe(401);
    const json = await res.json();
    expect(json).toEqual({ success: false, error: { code: ERROR_CODES.UNAUTHENTICATED, message: "Please sign in to continue." } });
  });

  it("an unexpected failure stays a generic 500 (no internal message leaks)", async () => {
    mockContext.mockRejectedValue(new Error("connect ECONNREFUSED 10.0.0.5:5432"));
    const res = await attentionGET();
    expect(res.status).toBe(500);
    const json = await res.json();
    expect(json.error.code).toBe(ERROR_CODES.INTERNAL_ERROR);
    expect(JSON.stringify(json)).not.toContain("ECONNREFUSED");
  });
});

describe("GET /api/auth/me", () => {
  it("returns the session in the standard success envelope", async () => {
    mockContext.mockResolvedValue({
      user: { id: "u1", email: "a@example.com", name: "A" },
      workspaceId: "ws_1",
      sessionId: "s1",
      membershipRole: "OWNER",
      workspaceName: "Mine",
    } as never);
    const res = await meGET(new Request("http://localhost/api/auth/me"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      success: true,
      data: { user: { id: "u1", email: "a@example.com", name: "A" }, workspaceId: "ws_1", workspaceName: "Mine", role: "OWNER" },
    });
  });
});
