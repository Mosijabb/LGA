import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    user: { findUnique: vi.fn() },
    membership: { findFirst: vi.fn(), create: vi.fn() },
    workspace: { create: vi.fn() },
  },
}));
vi.mock("@/lib/auth/session", () => ({
  createSession: vi.fn(async () => ({ token: "tok", sessionId: "s1" })),
  serializeSessionCookie: (t: string) => `lga_session=${t}; Path=/; HttpOnly`,
}));
vi.mock("@/lib/auth/login-throttle", () => ({
  isLoginThrottled: vi.fn(async () => false),
  recordLoginFailure: vi.fn(async () => undefined),
  clearLoginFailures: vi.fn(async () => undefined),
}));

import { prisma } from "@/lib/db/prisma";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { clearLoginFailures, isLoginThrottled, recordLoginFailure } from "@/lib/auth/login-throttle";
import { POST } from "@/app/api/auth/login/route";

const db = vi.mocked(prisma, true);
const PASSWORD = "correct horse battery";
const user = { id: "u1", email: "me@example.com", name: "Me", passwordHash: hashPassword(PASSWORD) };

function login(body: unknown, ip = "203.0.113.7") {
  return POST(
    new NextRequest("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify(body),
    })
  );
}

describe("POST /api/auth/login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(isLoginThrottled).mockResolvedValue(false);
    db.user.findUnique.mockResolvedValue(user as never);
    db.membership.findFirst.mockResolvedValue({ workspaceId: "w1" } as never);
  });

  it("signs in with the right password and sets an httpOnly session cookie", async () => {
    const res = await login({ email: "Me@Example.com", password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("lga_session=tok");
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");
    expect(db.user.findUnique).toHaveBeenCalledWith({ where: { email: "me@example.com" } });
    expect(vi.mocked(createSession)).toHaveBeenCalledWith(
      { id: "u1", email: "me@example.com", name: "Me" },
      "w1",
      expect.objectContaining({ ip: "203.0.113.7" })
    );
    expect(vi.mocked(clearLoginFailures)).toHaveBeenCalledWith("me@example.com");
  });

  it("rejects a wrong password with the generic message and records the failure", async () => {
    const res = await login({ email: "me@example.com", password: "wrong password" });
    expect(res.status).toBe(401);
    expect((await res.json()).error.message).toBe("Invalid email or password.");
    expect(vi.mocked(recordLoginFailure)).toHaveBeenCalledWith("me@example.com", "203.0.113.7", "u1");
    expect(vi.mocked(createSession)).not.toHaveBeenCalled();
  });

  it("gives the same answer for an unknown account", async () => {
    db.user.findUnique.mockResolvedValue(null);
    const res = await login({ email: "nobody@example.com", password: PASSWORD });
    expect(res.status).toBe(401);
    expect((await res.json()).error.message).toBe("Invalid email or password.");
  });

  it("refuses accounts without a password", async () => {
    db.user.findUnique.mockResolvedValue({ ...user, passwordHash: null } as never);
    const res = await login({ email: "me@example.com", password: PASSWORD });
    expect(res.status).toBe(401);
  });

  it("returns 429 when throttled, without checking the password", async () => {
    vi.mocked(isLoginThrottled).mockResolvedValue(true);
    const res = await login({ email: "me@example.com", password: PASSWORD });
    expect(res.status).toBe(429);
    expect(db.user.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a malformed body", async () => {
    const res = await login({ email: "not-an-email", password: "" });
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(res.status).toBeLessThan(500);
    expect(vi.mocked(createSession)).not.toHaveBeenCalled();
  });
});
