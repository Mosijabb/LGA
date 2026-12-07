import { describe, expect, it } from "vitest";

import { isProductionRuntime, safeNextPath, sharedWorkspaceEnabled } from "@/lib/workspace/access-mode";

const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;

describe("access mode", () => {
  it("treats NODE_ENV or VERCEL_ENV production as production", () => {
    expect(isProductionRuntime(env({ NODE_ENV: "production" }))).toBe(true);
    expect(isProductionRuntime(env({ NODE_ENV: "development", VERCEL_ENV: "production" }))).toBe(true);
    expect(isProductionRuntime(env({ NODE_ENV: "development", VERCEL_ENV: "preview" }))).toBe(false);
  });

  it("never enables the shared workspace in production", () => {
    expect(sharedWorkspaceEnabled(env({ NODE_ENV: "production", LGA_SHARED_WORKSPACE: "true" }))).toBe(false);
  });

  it("enables the shared workspace outside production unless turned off", () => {
    expect(sharedWorkspaceEnabled(env({ NODE_ENV: "development" }))).toBe(true);
    expect(sharedWorkspaceEnabled(env({ NODE_ENV: "development", LGA_SHARED_WORKSPACE: "false" }))).toBe(false);
  });
});

describe("safeNextPath", () => {
  it("keeps same-origin paths with their query", () => {
    expect(safeNextPath("/jobs?q=chemist")).toBe("/jobs?q=chemist");
  });

  it.each([null, "", "https://evil.example", "//evil.example", "/\\evil.example", "jobs", "/login?next=/x", "/api/jobs"])(
    "falls back to / for %s",
    (raw) => {
      expect(safeNextPath(raw)).toBe("/");
    }
  );
});
