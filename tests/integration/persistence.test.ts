import { describe, it, expect, afterAll } from "vitest";
import { PrismaClient } from "@prisma/client";
import { Decimal } from "@prisma/client/runtime/library";

/**
 * Integration tests that require a live PostgreSQL reachable via DATABASE_URL.
 *
 * When no database is configured/reachable, the DB-backed suites are skipped so
 * unit runs stay green without a DB. CI provides a PostgreSQL service container
 * and runs these for real.
 */

const connectionString = process.env.DATABASE_URL;

let prisma: PrismaClient | null = null;
let reachable = false;

async function tryConnect(): Promise<boolean> {
  if (!connectionString) {
    return false;
  }
  try {
    const candidate = new PrismaClient({ datasourceUrl: connectionString });
    await candidate.$queryRaw`SELECT 1`;
    prisma = candidate;
    return true;
  } catch {
    return false;
  }
}

// Top-level await: establish connectivity once, before the suites are defined,
// so `reachable` is known when we choose to skip or run.
reachable = await tryConnect();

afterAll(async () => {
  await prisma?.$disconnect();
});

const uniq = (p: string) => `${p}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const dbSuite = reachable ? describe : describe.skip;

dbSuite("persistence foundation (PostgreSQL)", () => {
  it("connects to PostgreSQL", async () => {
    const rows = await prisma!.$queryRaw<{ version: string }[]>`SELECT version()`;
    expect(rows[0]?.version).toMatch(/PostgreSQL/);
  });

  it("creates a workspace + owner membership and lists it back", async () => {
    const db = prisma!;
    const ws = await db.workspace.create({ data: { name: uniq("iso-ws") } });
    const user = await db.user.create({ data: { email: uniq("u") + "@lagomium.test", isDev: false } });
    await db.membership.create({ data: { workspaceId: ws.id, userId: user.id, role: "OWNER" } });

    const memberships = await db.membership.findMany({ where: { userId: user.id }, include: { workspace: true } });
    expect(memberships).toHaveLength(1);
    expect(memberships[0]?.workspace.id).toBe(ws.id);

    await db.workspace.delete({ where: { id: ws.id } });
    await db.user.delete({ where: { id: user.id } });
  });

  it("enforces workspace isolation: a workspace cannot see another's data", async () => {
    const db = prisma!;
    const wsA = await db.workspace.create({ data: { name: uniq("iso-a") } });
    const wsB = await db.workspace.create({ data: { name: uniq("iso-b") } });
    const src = await db.jobSource.create({
      data: { workspaceId: wsA.id, kind: "greenhouse", name: "gh", config: {} },
    });
    await db.jobListing.create({
      data: {
        workspaceId: wsA.id,
        sourceId: src.id,
        sourceUrl: "https://example.com/j/1",
        title: "Engineer",
        company: "Acme",
        contentHash: "hash-a",
        externalId: "1",
      },
    });

    const bListings = await db.jobListing.findMany({ where: { workspaceId: wsB.id } });
    expect(bListings).toHaveLength(0);

    await db.workspace.delete({ where: { id: wsA.id } });
    await db.workspace.delete({ where: { id: wsB.id } });
  });

  it("persists Decimal cost exactly and records cost basis", async () => {
    const db = prisma!;
    const ws = await db.workspace.create({ data: { name: uniq("cost-ws") } });
    const agent = await db.agent.create({ data: { workspaceId: ws.id, name: "agent" } });
    const exec = await db.agentExecution.create({
      data: { workspaceId: ws.id, agentId: agent.id, task: "semantic_match", requestedModelId: "m1" },
    });
    await db.executionAttempt.create({
      data: {
        executionId: exec.id,
        attemptNumber: 1,
        modelId: "m1",
        status: "SUCCEEDED",
        promptTokens: 1000,
        completionTokens: 500,
        totalTokens: 1500,
        cost: new Decimal("0.005"),
        costBasis: "ACTUAL",
      },
    });

    const attempts = await db.executionAttempt.findMany({ where: { executionId: exec.id } });
    expect(attempts).toHaveLength(1);
    expect(attempts[0]?.cost?.toFixed(10)).toBe("0.0050000000");
    expect(attempts[0]?.costBasis).toBe("ACTUAL");

    await db.workspace.delete({ where: { id: ws.id } });
  });

  it("reconstructs an execution with a fallback attempt (ordered attempts)", async () => {
    const db = prisma!;
    const ws = await db.workspace.create({ data: { name: uniq("fb-ws") } });
    const exec = await db.agentExecution.create({
      data: {
        workspaceId: ws.id,
        task: "job_analysis",
        requestedModelId: "primary",
        status: "SUCCEEDED",
        actualModelId: "fallback",
        usedFallback: true,
      },
    });
    await db.executionAttempt.create({ data: { executionId: exec.id, attemptNumber: 1, modelId: "primary", status: "FAILED", errorSummary: "rate limit" } });
    await db.executionAttempt.create({ data: { executionId: exec.id, attemptNumber: 2, modelId: "fallback", status: "SUCCEEDED" } });

    const attempts = await db.executionAttempt.findMany({ where: { executionId: exec.id }, orderBy: { attemptNumber: "asc" } });
    expect(attempts.map((a) => [a.attemptNumber, a.modelId, a.status])).toEqual([
      [1, "primary", "FAILED"],
      [2, "fallback", "SUCCEEDED"],
    ]);

    await db.workspace.delete({ where: { id: ws.id } });
  });

  it("enforces the (sourceId, externalId) unique constraint for listings", async () => {
    const db = prisma!;
    const ws = await db.workspace.create({ data: { name: uniq("job-ws") } });
    const src = await db.jobSource.create({ data: { workspaceId: ws.id, kind: "greenhouse", name: "gh", config: {} } });
    const base = {
      workspaceId: ws.id,
      sourceId: src.id,
      sourceUrl: "https://example.com/j/1",
      title: "Engineer",
      company: "Acme",
      contentHash: "h1",
      externalId: "ext-1",
    };
    await db.jobListing.create({ data: base });
    await expect(db.jobListing.create({ data: base })).rejects.toThrow();

    await db.workspace.delete({ where: { id: ws.id } });
  });
});

describe("seed invariants (skipped without PostgreSQL)", () => {
  it.skipIf(!reachable)("user upsert by email is idempotent", async () => {
    const db = prisma!;
    const email = uniq("seed") + "@lagomium.local";
    const u1 = await db.user.upsert({ where: { email }, update: { isDev: true }, create: { email, isDev: true } });
    const u2 = await db.user.upsert({ where: { email }, update: { isDev: true }, create: { email, isDev: true } });
    expect(u1.id).toBe(u2.id);
    await db.user.delete({ where: { id: u1.id } });
  });
});
