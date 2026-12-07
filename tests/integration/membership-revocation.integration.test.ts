import { afterAll, describe, expect, it } from "vitest";
import { PrismaClient } from "@prisma/client";

/**
 * Real-PostgreSQL check of the session -> membership rule: a valid, unexpired
 * session stops working as soon as the user's membership in the session's
 * workspace is removed, and the orphaned session row is deleted.
 * Skipped when DATABASE_URL is not reachable.
 */
const connectionString = process.env.DATABASE_URL;
let probe: PrismaClient | null = null;
let reachable = false;
if (connectionString) {
  try {
    probe = new PrismaClient({ datasourceUrl: connectionString });
    await probe.$queryRaw`SELECT 1`;
    reachable = true;
  } catch {
    reachable = false;
  }
}

afterAll(async () => {
  await probe?.$disconnect();
});

describe.skipIf(!reachable)("session requires current membership (PostgreSQL)", () => {
  it("revokes access when the membership is removed", async () => {
    process.env.LGA_SESSION_SECRET ??= "integration-test-session-secret-0123456789abcdef";
    process.env.LGA_SHARED_WORKSPACE = "false";
    const { prisma } = await import("@/lib/db/prisma");
    const { createSession } = await import("@/lib/auth/session");
    const { getWorkspaceContext } = await import("@/lib/workspace/context");

    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const user = await prisma.user.create({ data: { email: `member-${tag}@example.test`, name: "Member" } });
    const workspace = await prisma.workspace.create({ data: { name: `WS ${tag}` } });
    const membership = await prisma.membership.create({
      data: { userId: user.id, workspaceId: workspace.id, role: "MEMBER" },
    });

    try {
      const { token, sessionId } = await createSession({ id: user.id, email: user.email, name: user.name }, workspace.id);
      const request = () => new Request("http://localhost/api/jobs", { headers: { cookie: `lga_session=${token}` } });

      const ctx = await getWorkspaceContext(request());
      expect(ctx.workspaceId).toBe(workspace.id);
      expect(ctx.membershipRole).toBe("MEMBER");
      expect(ctx.workspaceName).toBe(workspace.name);

      await prisma.membership.delete({ where: { id: membership.id } });

      const error = await getWorkspaceContext(request()).catch((e: unknown) => e);
      expect(error).toMatchObject({ code: "UNAUTHENTICATED" });
      expect(await prisma.session.findUnique({ where: { id: sessionId } })).toBeNull();
    } finally {
      await prisma.session.deleteMany({ where: { userId: user.id } });
      await prisma.membership.deleteMany({ where: { userId: user.id } });
      await prisma.workspace.delete({ where: { id: workspace.id } });
      await prisma.user.delete({ where: { id: user.id } });
    }
  });
});
