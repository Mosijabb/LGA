import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

// The module under test imports prisma and the session resolver. Mock both so the
// unit test exercises only the fallback logic, without a database.
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn(), upsert: vi.fn() },
    membership: { findFirst: vi.fn(), create: vi.fn() },
    workspace: { create: vi.fn(), findUnique: vi.fn() },
    session: { findUnique: vi.fn(), deleteMany: vi.fn() },
  },
}));

vi.mock("@/lib/auth/session", () => ({
  resolveSession: vi.fn(),
  tokenFromCookieHeader: () => "test-token",
}));

import { prisma } from "@/lib/db/prisma";
import { resolveSession } from "@/lib/auth/session";

const mockedPrisma = vi.mocked(prisma);
const mockedResolveSession = vi.mocked(resolveSession);

const unauthenticatedMessage = "Please sign in to continue.";

function makeRequest(): Request {
  return new Request("http://localhost/api/jobs", {
    headers: { cookie: "lga_session=test-token" },
  });
}

type GetCtx = (request: Request) => Promise<unknown>;
const getWorkspaceContext = (await import("@/lib/workspace/context")).getWorkspaceContext as GetCtx;

describe("getWorkspaceContext shared-workspace fallback", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetAllMocks();
    // Default: no session at all -> triggers the fallback path.
    mockedResolveSession.mockResolvedValue(null);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("returns the shared workspace when NODE_ENV is development (unchanged behaviour)", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.VERCEL_ENV;
    delete process.env.LGA_SHARED_WORKSPACE;

    const sharedUser = { id: "shared_user", email: "shared@lagomium.local", name: "Shared User" };
    const workspace = { id: "shared_ws", name: "Shared Workspace" };
    mockedPrisma.user.findUnique.mockResolvedValue(sharedUser);
    mockedPrisma.membership.findFirst.mockResolvedValue({ role: "OWNER", workspace });

    const ctx = (await getWorkspaceContext(makeRequest())) as {
      workspaceId: string;
      sessionId: string;
    };

    expect(ctx.workspaceId).toBe("shared_ws");
    expect(ctx.sessionId).toBe("shared-workspace");
    expect(mockedPrisma.user.findUnique).toHaveBeenCalled();
  });

  it("DISABLES the shared fallback when NODE_ENV=production and throws unauthenticated", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.VERCEL_ENV;
    // Explicitly NOT "false" to prove production overrides the opt-in.
    delete process.env.LGA_SHARED_WORKSPACE;

    const error = await getWorkspaceContext(makeRequest()).catch((e) => e);

    expect(error).toBeDefined();
    expect(error.code).toBe("UNAUTHENTICATED");
    expect(error.message).toBe(unauthenticatedMessage);
    // The shared workspace must never be touched in production.
    expect(mockedPrisma.user.findUnique).not.toHaveBeenCalled();
    expect(mockedPrisma.membership.findFirst).not.toHaveBeenCalled();
    expect(mockedPrisma.workspace.create).not.toHaveBeenCalled();
  });

  it("DISABLES the shared fallback when VERCEL_ENV=production even if NODE_ENV is development", async () => {
    process.env.NODE_ENV = "development";
    process.env.VERCEL_ENV = "production";
    delete process.env.LGA_SHARED_WORKSPACE;

    const error = await getWorkspaceContext(makeRequest()).catch((e) => e);

    expect(error.code).toBe("UNAUTHENTICATED");
    expect(error.message).toBe(unauthenticatedMessage);
    expect(mockedPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it("DISABLES the shared fallback when both NODE_ENV and VERCEL_ENV are production", async () => {
    process.env.NODE_ENV = "production";
    process.env.VERCEL_ENV = "production";
    delete process.env.LGA_SHARED_WORKSPACE;

    const error = await getWorkspaceContext(makeRequest()).catch((e) => e);

    expect(error.code).toBe("UNAUTHENTICATED");
  });

  it("still allows a valid session in production (no false rejections)", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.VERCEL_ENV;

    const workspaceId = "ws_real";
    mockedResolveSession.mockResolvedValue({
      user: { id: "u1", email: "a@b.c", name: "A" },
      workspaceId,
      sessionId: "s1",
    } as never);
    mockedPrisma.membership.findFirst.mockResolvedValue({ role: "MEMBER", workspace: { name: "My Workspace" } } as never);

    const ctx = (await getWorkspaceContext(makeRequest())) as {
      workspaceId: string;
      membershipRole: string;
      workspaceName: string;
    };

    expect(ctx.workspaceId).toBe(workspaceId);
    expect(ctx.membershipRole).toBe("MEMBER");
    expect(ctx.workspaceName).toBe("My Workspace");
  });

  it("rejects a valid session whose membership was removed, and deletes that session", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.VERCEL_ENV;

    mockedResolveSession.mockResolvedValue({
      user: { id: "u1", email: "a@b.c", name: "A" },
      workspaceId: "ws_real",
      sessionId: "s1",
    } as never);
    mockedPrisma.membership.findFirst.mockResolvedValue(null);
    mockedPrisma.session.deleteMany.mockResolvedValue({ count: 1 } as never);

    const error = await getWorkspaceContext(makeRequest()).catch((e) => e);

    expect(error.code).toBe("UNAUTHENTICATED");
    expect(mockedPrisma.membership.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { workspaceId: "ws_real", userId: "u1" } })
    );
    expect(mockedPrisma.session.deleteMany).toHaveBeenCalledWith({ where: { id: "s1" } });
  });

  it("does not fall back to the shared workspace for a revoked member, even in development", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.VERCEL_ENV;
    delete process.env.LGA_SHARED_WORKSPACE;

    mockedResolveSession.mockResolvedValue({
      user: { id: "u1", email: "a@b.c", name: "A" },
      workspaceId: "ws_real",
      sessionId: "s1",
    } as never);
    mockedPrisma.membership.findFirst.mockResolvedValue(null);
    mockedPrisma.session.deleteMany.mockResolvedValue({ count: 1 } as never);

    const error = await getWorkspaceContext(makeRequest()).catch((e) => e);
    expect(error.code).toBe("UNAUTHENTICATED");
    expect(mockedPrisma.user.findUnique).not.toHaveBeenCalled();
  });
});
