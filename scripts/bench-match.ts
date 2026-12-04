/**
 * Match-write benchmark: sequential per-job upserts vs chunked transactions.
 *
 * Reproduces the two write strategies used by POST /api/jobs/match for 50 jobs
 * against the database in DATABASE_URL, and prints wall-clock time, statement
 * count and round trips for each. It creates an isolated workspace + 50
 * listings, times both strategies, then deletes the workspace (cascade) so no
 * data is left behind. The database is NOT migrated by this script.
 *
 * Run: npx tsx scripts/bench-match.ts
 */
import { PrismaClient } from "@prisma/client";
import type { MatchBand } from "@prisma/client";

// Load .env (Node >= 20.12) so DATABASE_URL is available to Prisma. Optional.
try {
  (process as unknown as { loadEnvFile?: (path?: string) => void }).loadEnvFile?.(".env");
} catch {
  // Fall back to the ambient environment.
}

const JOB_COUNT = 50;
const CHUNK_SIZE = 25; // mirrors MATCH_WRITE_CHUNK_SIZE

const prisma = new PrismaClient();
const uniq = (prefix: string) => `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

function matchPayload(workspaceId: string, jobId: string, index: number) {
  const score = 40 + (index % 50);
  const band: MatchBand = score >= 75 ? "STRONG" : score >= 60 ? "GOOD" : score >= 40 ? "POSSIBLE" : "POOR";
  return {
    workspaceId,
    jobId,
    score,
    band,
    breakdownJson: { skills: score },
    evidenceJson: {},
    matchedJson: { matched: ["typescript"] },
    missingJson: { missing: [] },
    concernsJson: { concerns: [] },
    reasonsJson: { reasons: ["benchmark"] },
    weightsJson: { skills: 0.3 },
    semanticDelta: 0,
  };
}

/** Emulates the pre-fix path: one findFirst + one create/update per job. */
async function sequential(workspaceId: string, jobIds: string[]) {
  let statements = 0;
  const start = performance.now();
  for (const [index, jobId] of jobIds.entries()) {
    statements += 1;
    const existing = await prisma.matchAnalysis.findFirst({ where: { workspaceId, jobId } });
    statements += 1;
    if (existing) {
      await prisma.matchAnalysis.update({
        where: { id: existing.id },
        data: { ...matchPayload(workspaceId, jobId, index), computedAt: new Date() },
      });
    } else {
      await prisma.matchAnalysis.create({ data: matchPayload(workspaceId, jobId, index) });
    }
  }
  return { ms: performance.now() - start, statements, roundTrips: statements };
}

/** Mirror of bulkUpsertMatchAnalyses: chunked $transaction of upserts. */
async function batched(workspaceId: string, jobIds: string[]) {
  let statements = 0;
  let roundTrips = 0;
  const start = performance.now();
  for (let offset = 0; offset < jobIds.length; offset += CHUNK_SIZE) {
    const chunk = jobIds.slice(offset, offset + CHUNK_SIZE);
    roundTrips += 1;
    await prisma.$transaction(
      chunk.map((jobId, inner) =>
        prisma.matchAnalysis.upsert({
          where: { workspaceId_jobId: { workspaceId, jobId } },
          create: matchPayload(workspaceId, jobId, offset + inner),
          update: { ...matchPayload(workspaceId, jobId, offset + inner), computedAt: new Date() },
        })
      )
    );
    statements += chunk.length;
  }
  return { ms: performance.now() - start, statements, roundTrips };
}

async function main(): Promise<void> {
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch (error) {
    console.log("SKIP: database not reachable via DATABASE_URL.", String(error));
    return;
  }

  const workspace = await prisma.workspace.create({ data: { name: uniq("bench-ws") } });
  const source = await prisma.jobSource.create({
    data: { workspaceId: workspace.id, kind: "fixture", name: "benchmark", config: {} },
  });
  const jobs: { id: string }[] = [];
  for (let i = 0; i < JOB_COUNT; i += 1) {
    jobs.push(
      await prisma.jobListing.create({
        data: {
          workspaceId: workspace.id,
          sourceId: source.id,
          sourceUrl: `https://bench.example/jobs/${i}`,
          title: `Engineer ${i}`,
          company: "Benchmark Co",
          contentHash: `bench-${i}`,
          externalId: `bench-${i}`,
        },
        select: { id: true },
      })
    );
  }
  const jobIds = jobs.map((job) => job.id);

  try {
    const before = await sequential(workspace.id, jobIds);
    // Reset so the batched run writes the same 50 rows (upsert = create).
    await prisma.matchAnalysis.deleteMany({ where: { workspaceId: workspace.id } });
    const after = await batched(workspace.id, jobIds);
    const rows = await prisma.matchAnalysis.count({ where: { workspaceId: workspace.id } });

    console.log(`\nMatch write benchmark — ${JOB_COUNT} jobs (match rows written: ${rows})\n`);
    console.log("strategy    | time (ms) | statements | round trips");
    console.log("------------|-----------|------------|------------");
    console.log(`sequential  | ${before.ms.toFixed(1).padStart(9)} | ${String(before.statements).padStart(10)} | ${before.roundTrips}`);
    console.log(`batched(25) | ${after.ms.toFixed(1).padStart(9)} | ${String(after.statements).padStart(10)} | ${after.roundTrips}`);
    console.log(
      `\nspeedup: ${(before.ms / Math.max(after.ms, 0.001)).toFixed(1)}x   round-trip reduction: ${(before.roundTrips / after.roundTrips).toFixed(0)}x\n`
    );
  } finally {
    await prisma.workspace.delete({ where: { id: workspace.id } });
    await prisma.$disconnect();
  }
}

await main();
