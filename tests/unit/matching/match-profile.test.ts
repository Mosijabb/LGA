import { describe, expect, it, vi, beforeEach } from "vitest";

// The loader reads the Master CV through the repository; mock it so no database
// is touched and the "no Master CV" branch can be exercised directly.
vi.mock("@/lib/db/repositories/profile", () => ({
  getMasterCvContent: vi.fn(),
}));

import { getMasterCvContent } from "@/lib/db/repositories/profile";
import { loadMatchProfile, NO_MASTER_CV_MESSAGE } from "@/lib/matching/profile";

const mockGetMasterCvContent = vi.mocked(getMasterCvContent);

const masterCv = {
  id: "cv_1",
  workspaceId: "ws_123",
  contentJson: { skills: ["typescript"], employment: [], education: [] },
  preferencesJson: {},
};

describe("loadMatchProfile", () => {
  beforeEach(() => vi.resetAllMocks());

  it("returns a clear 'missing' result when the workspace has no Master CV", async () => {
    mockGetMasterCvContent.mockResolvedValue({ ok: true, data: null } as never);

    const result = await loadMatchProfile("ws_123");

    expect(result.ok).toBe(false);
    if (result.ok || !result.missing) throw new Error("expected a missing-CV result");
    expect(result.message).toBe(NO_MASTER_CV_MESSAGE);
    // No profile is produced, so a caller cannot score against empty facts.
    expect((result as { profile?: unknown }).profile).toBeUndefined();
  });

  it("propagates a repository error as a non-missing failure", async () => {
    mockGetMasterCvContent.mockResolvedValue({
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "db error" },
    } as never);

    const result = await loadMatchProfile("ws_123");

    expect(result.ok).toBe(false);
    if (result.ok || result.missing) throw new Error("expected a non-missing failure");
    expect(result.error.code).toBe("INTERNAL_ERROR");
  });

  it("builds a matching profile from the active Master CV", async () => {
    mockGetMasterCvContent.mockResolvedValue({
      ok: true,
      data: { masterCv, content: { skills: ["typescript"] }, normalized: {} },
    } as never);

    const result = await loadMatchProfile("ws_123");

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected an ok result");
    expect(result.masterCv.id).toBe("cv_1");
    expect(result.profile.skills).toContain("typescript");
  });
});
