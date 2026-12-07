import { beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";

/**
 * Every path segment and query parameter is validated with zod before it
 * reaches Prisma; invalid input is a 400 VALIDATION_ERROR (never a 500 or a
 * silently ignored filter).
 */
vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(async () => ({ workspaceId: "ws_1", user: { id: "u1" }, sessionId: "s1" })),
}));
vi.mock("next/headers", () => ({ headers: vi.fn(async () => new Headers()) }));
vi.mock("@/lib/db/prisma", () => ({
  prisma: {
    searchRun: { findFirst: vi.fn(async () => null) },
    applicationEvent: { findMany: vi.fn(async () => []) },
    applicationDocument: { findMany: vi.fn(async () => []) },
    matchAnalysis: { findMany: vi.fn(async () => []) },
  },
}));
vi.mock("@/features/reports/activity-report", () => ({
  buildActivityReport: vi.fn(async () => ({ rows: [] })),
  reportToCsv: vi.fn(() => "a,b\n"),
}));
vi.mock("@/lib/db/repositories/job-source", () => ({
  listJobSources: vi.fn(async () => ({ ok: true, data: [] })),
  createJobSource: vi.fn(),
  getJobSource: vi.fn(async () => ({ ok: true, data: null })),
  updateJobSource: vi.fn(),
  deleteJobSource: vi.fn(),
}));

import { NextRequest } from "next/server";

import { csvList, idParam, isoDate, parseIdParam, parseQuery } from "@/lib/api/params";
import { GET as getRun } from "@/app/api/search/runs/[id]/route";
import { GET as exportReport } from "@/app/api/reports/export/route";
import { GET as listSources } from "@/app/api/jobs/sources/route";
import { GET as getSource } from "@/app/api/jobs/sources/[id]/route";
import { GET as getActivity } from "@/app/api/activity/route";
import { buildActivityReport } from "@/features/reports/activity-report";
import { listJobSources } from "@/lib/db/repositories/job-source";
import { prisma } from "@/lib/db/prisma";

const params = (value: Record<string, string>) => ({ params: Promise.resolve(value) });

describe("param helpers", () => {
  it("accepts cuid-like ids and rejects anything else", () => {
    expect(idParam.safeParse("cmabc123xyz").success).toBe(true);
    expect(idParam.safeParse("").success).toBe(false);
    expect(idParam.safeParse("../etc").success).toBe(false);
    expect(idParam.safeParse("a".repeat(65)).success).toBe(false);
    expect(idParam.safeParse("id with space").success).toBe(false);
  });

  it("parseIdParam throws a VALIDATION_ERROR AppError", async () => {
    await expect(parseIdParam(Promise.resolve({ id: "x;drop" }))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(parseIdParam(undefined)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("parseQuery treats empty values as absent", () => {
    const schema = z.object({ status: z.enum(["A"]).optional() });
    expect(parseQuery(new Request("http://x/?status="), schema)).toEqual({});
    expect(() => parseQuery(new Request("http://x/?status=B"), schema)).toThrow();
  });

  it("isoDate and csvList", () => {
    expect(isoDate.safeParse("2026-12-07").success).toBe(true);
    expect(isoDate.safeParse("2026-13-45").success).toBe(false);
    expect(isoDate.safeParse("yesterday").success).toBe(false);
    expect(csvList(z.enum(["a", "b"])).parse("a, b")).toEqual(["a", "b"]);
    expect(csvList(z.enum(["a", "b"])).safeParse("a,c").success).toBe(false);
  });
});

describe("routes", () => {
  beforeEach(() => vi.clearAllMocks());

  it("GET /api/search/runs/[id] validates the id from params (not the raw path)", async () => {
    const bad = await getRun(new NextRequest("http://localhost/api/search/runs/x"), params({ id: "bad id!" }));
    expect(bad.status).toBe(400);
    expect(vi.mocked(prisma.searchRun.findFirst)).not.toHaveBeenCalled();

    const missing = await getRun(new NextRequest("http://localhost/api/search/runs/run1"), params({ id: "run1" }));
    expect(missing.status).toBe(404);
    expect(vi.mocked(prisma.searchRun.findFirst)).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "run1", workspaceId: "ws_1" } })
    );
  });

  it("GET /api/reports/export rejects bad dates/format instead of silently defaulting", async () => {
    for (const qs of ["from=notadate", "to=2026-02-31x", "format=xml", "from=2026-12-10&to=2026-12-01"]) {
      const res = await exportReport(new NextRequest(`http://localhost/api/reports/export?${qs}`), {});
      expect(res.status, qs).toBe(400);
    }
    expect(vi.mocked(buildActivityReport)).not.toHaveBeenCalled();

    const ok = await exportReport(new NextRequest("http://localhost/api/reports/export?from=2026-11-01&to=2026-12-01&format=json"), {});
    expect(ok.status).toBe(200);
  });

  it("GET /api/jobs/sources validates enabled/kind", async () => {
    const bad = await listSources(new NextRequest("http://localhost/api/jobs/sources?kind=NOPE"), {});
    expect(bad.status).toBe(400);
    const good = await listSources(new NextRequest("http://localhost/api/jobs/sources?enabled=true"), {});
    expect(good.status).toBe(200);
    expect(vi.mocked(listJobSources)).toHaveBeenCalledWith({ workspaceId: "ws_1", enabled: true, kind: undefined });
  });

  it("GET /api/jobs/sources/[id] validates the id", async () => {
    const res = await getSource(new NextRequest("http://localhost/api/jobs/sources/x"), params({ id: "../x" }));
    expect(res.status).toBe(400);
  });

  it("GET /api/activity rejects unknown sort keys, types and dates with 400", async () => {
    for (const qs of ["sortBy=password", "type=secret", "dateFrom=2026-99-99", "limit=0", "limit=5000"]) {
      const res = await getActivity(new Request(`http://localhost/api/activity?${qs}`));
      expect(res.status, qs).toBe(400);
    }
  });
});
