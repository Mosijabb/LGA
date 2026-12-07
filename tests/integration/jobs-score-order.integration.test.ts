import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "@prisma/client";

vi.mock("server-only", () => ({}));

// ---------------------------------------------------------------------------
// GET /api/jobs?sortBy=score against a real PostgreSQL database: the score
// order is computed by the database (MatchAnalysis ordered by score, unscored
// jobs appended), so check it end to end, across pages, and that it never
// returns another workspace's jobs. Skipped when no database is reachable.
// ---------------------------------------------------------------------------

const connectionString = process.env.DATABASE_URL;
let db: PrismaClient | null = null;

async function tryConnect(): Promise<boolean> {
  if (!connectionString) return false;
  try {
    const candidate = new PrismaClient({ datasourceUrl: connectionString });
    await candidate.$queryRaw`SELECT "score" FROM "MatchAnalysis" LIMIT 1`;
    db = candidate;
    return true;
  } catch {
    return false;
  }
}

const reachable = await tryConnect();
const dbSuite = reachable ? describe : describe.skip;

const workspace = { workspaceId: "" };
vi.mock("@/lib/workspace/context", () => ({
  getWorkspaceContext: vi.fn(async () => ({ ...workspace, user: { id: "u" }, sessionId: "s" })),
}));

dbSuite("GET /api/jobs score order (PostgreSQL)", () => {
  const created: string[] = [];
  // [score or null, days ago first seen]
  const fixture: Array<[number | null, number]> = [
    [80, 3], [null, 1], [55, 2], [80, 1], [92, 9], [null, 4], [55, 5], [10, 2], [null, 0], [80, 7], [67, 6], [null, 8], [0, 3], [100, 2],
  ];
  const expectedIds: Record<"asc" | "desc", string[]> = { asc: [], desc: [] };

  beforeAll(async () => {
    const tag = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    for (const name of ["score-order-a", "score-order-b"]) {
      const ws = await db!.workspace.create({ data: { name: `${name}-${tag}` } });
      created.push(ws.id);
      const source = await db!.jobSource.create({ data: { workspaceId: ws.id, kind: "rss", name: "feed", config: {} } });
      for (const [i, [score, daysAgo]] of fixture.entries()) {
        const job = await db!.jobListing.create({
          data: {
            workspaceId: ws.id,
            sourceId: source.id,
            externalId: `ext-${i}`,
            sourceUrl: `https://example.com/${i}`,
            title: `Job ${i}`,
            company: "Acme",
            contentHash: `hash-${i}`,
            firstSeenAt: new Date(Date.UTC(2026, 0, 20 - daysAgo, 12)),
          },
        });
        if (score !== null) {
          await db!.matchAnalysis.create({
            data: {
              workspaceId: ws.id, jobId: job.id, score, band: "GOOD",
              breakdownJson: {}, evidenceJson: {}, matchedJson: {}, missingJson: {}, concernsJson: {}, reasonsJson: {}, weightsJson: {},
            },
          });
        }
      }
    }
    workspace.workspaceId = created[0]!;

    const jobs = await db!.jobListing.findMany({
      where: { workspaceId: created[0] },
      select: { id: true, firstSeenAt: true, matches: { select: { score: true } } },
    });
    for (const dir of ["asc", "desc"] as const) {
      const recency = (a: (typeof jobs)[number], b: (typeof jobs)[number]) =>
        b.firstSeenAt.getTime() - a.firstSeenAt.getTime() || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
      const scored = jobs.filter((j) => j.matches.length).sort((a, b) => {
        const d = a.matches[0]!.score - b.matches[0]!.score;
        return (dir === "asc" ? d : -d) || recency(a, b);
      });
      const unscored = jobs.filter((j) => !j.matches.length).sort(recency);
      expectedIds[dir] = [...scored, ...unscored].map((j) => j.id);
    }
  });

  afterAll(async () => {
    if (created.length) await db!.workspace.deleteMany({ where: { id: { in: created } } });
    await db?.$disconnect();
  });

  it.each(["asc", "desc"] as const)("pages through every job once in score order, unscored last (%s)", async (dir) => {
    const { NextRequest } = await import("next/server");
    const { GET } = await import("@/app/api/jobs/route");
    for (const limit of [1, 4, 5, 14, 50]) {
      const seen: string[] = [];
      for (let offset = 0; offset < fixture.length; offset += limit) {
        const res = await GET(new NextRequest(`http://localhost/api/jobs?sortBy=score&sortDir=${dir}&limit=${limit}&offset=${offset}`), {});
        const json = await res.json();
        expect(res.status).toBe(200);
        expect(json.data.total).toBe(fixture.length);
        seen.push(...json.data.jobs.map((j: { id: string }) => j.id));
      }
      expect(seen).toEqual(expectedIds[dir]);
    }
  });

  it("applies a score bound in the database and excludes unscored jobs", async () => {
    const { NextRequest } = await import("next/server");
    const { GET } = await import("@/app/api/jobs/route");
    const res = await GET(new NextRequest("http://localhost/api/jobs?sortBy=score&minScore=60&maxScore=90"), {});
    const json = await res.json();
    expect(json.data.jobs.map((j: { score: number }) => j.score)).toEqual([80, 80, 80, 67]);
    expect(json.data.total).toBe(4);
  });
});
