import { mkdtemp } from "node:fs/promises";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { PrismaClient } from "@prisma/client";

// Shared helpers for the CV import PostgreSQL integration tests. The suites are
// skipped automatically when no reachable database is configured, matching the
// existing master-cv integration test.

export const connectionString = process.env.DATABASE_URL;

export async function connectDb(): Promise<PrismaClient | null> {
  if (!connectionString) return null;
  try {
    const client = new PrismaClient({ datasourceUrl: connectionString });
    await client.$queryRaw`SELECT 1`;
    // The import columns come from migration 0002; skip (rather than fail with a
    // confusing error) if the database has not been migrated.
    await client.$queryRaw`SELECT "dedupeKey", "extractedText" FROM "Upload" LIMIT 1`;
    return client;
  } catch {
    return null;
  }
}

export const uniq = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export function fixture(name: string): Buffer {
  return readFileSync(path.resolve(__dirname, "../fixtures/cv", name));
}

export function makeTempDir(prefix: string): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), prefix));
}

/** Create a user + workspace + OWNER membership + session token. */
export async function createTenant(prisma: PrismaClient, label: string) {
  const user = await prisma.user.create({
    data: { email: `${uniq(label)}@example.test`, name: label },
  });
  const workspace = await prisma.workspace.create({ data: { name: uniq(label) } });
  await prisma.membership.create({
    data: { workspaceId: workspace.id, userId: user.id, role: "OWNER" },
  });
  return { user, workspaceId: workspace.id };
}
