// ---------------------------------------------------------------------------
// Job source, job listing & application repository (foundations)
// ---------------------------------------------------------------------------
// M1 only stores/reads these records; there are no connectors, normalization or
// matching algorithms. `contentHash` is the dedupe/idempotency key that M4
// ingestion will compute and use with the unique (sourceId, externalId) and the
// workspace-scoped lookups below.
import "server-only";

import { Decimal } from "@prisma/client/runtime/library";
import type { ApplicationStatus, JobListing } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";
import { dbCall } from "./base";
import type { DbResult } from "@/lib/db/errors";

export interface CreateJobListingInput {
  workspaceId: string;
  sourceId: string;
  externalId: string | null;
  sourceUrl: string;
  title: string;
  company: string;
  location?: string | null;
  employmentType?: string | null;
  salaryRaw?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
  isRemote?: boolean | null;
  contentHash: string;
  rawPayload?: Record<string, unknown> | null;
}

export async function createJobSource(input: {
  workspaceId: string;
  kind: string;
  name: string;
  config?: Record<string, unknown>;
}) {
  try {
    return await prisma.jobSource.create({
      data: {
        workspaceId: input.workspaceId,
        kind: input.kind,
        name: input.name,
        config: (input.config ?? {}) as object,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createJobSource" });
  }
}

export async function listJobSourcesByWorkspace(workspaceId: string) {
  try {
    return await prisma.jobSource.findMany({ where: { workspaceId }, orderBy: { createdAt: "asc" } });
  } catch (error) {
    throw toDbError(error, { operation: "listJobSourcesByWorkspace" });
  }
}

export async function listJobListingsByWorkspace(workspaceId: string, limit = 50) {
  try {
    return await prisma.jobListing.findMany({
      where: { workspaceId },
      orderBy: { firstSeenAt: "desc" },
      take: limit,
    });
  } catch (error) {
    throw toDbError(error, { operation: "listJobListingsByWorkspace" });
  }
}

/** Upsert a job listing by (sourceId, externalId) — idempotent ingestion. */
export async function upsertJobListing(
  input: CreateJobListingInput
): Promise<DbResult<{ listing: JobListing; created: boolean }>> {
  return dbCall(
    async () => {
      const existing = input.externalId
        ? await prisma.jobListing.findUnique({
            where: { sourceId_externalId: { sourceId: input.sourceId, externalId: input.externalId } },
          })
        : await prisma.jobListing.findFirst({ where: { sourceId: input.sourceId, contentHash: input.contentHash } });

      if (existing) {
        const updated = await prisma.jobListing.update({
          where: { id: existing.id },
          data: { lastSeenAt: new Date() },
        });
        return { listing: updated, created: false };
      }

      const created = await prisma.jobListing.create({
        data: {
          workspaceId: input.workspaceId,
          sourceId: input.sourceId,
          externalId: input.externalId,
          sourceUrl: input.sourceUrl,
          title: input.title,
          company: input.company,
          location: input.location ?? null,
          employmentType: input.employmentType ?? null,
          salaryRaw: input.salaryRaw ?? null,
          salaryMin: input.salaryMin != null ? new Decimal(input.salaryMin) : null,
          salaryMax: input.salaryMax != null ? new Decimal(input.salaryMax) : null,
          currency: input.currency ?? null,
          isRemote: input.isRemote ?? null,
          contentHash: input.contentHash,
          rawPayload: (input.rawPayload ?? undefined) as object | undefined,
        },
      });
      return { listing: created, created: true };
    },
    { operation: "upsertJobListing", workspaceId: input.workspaceId, sourceId: input.sourceId }
  );
}

export async function createApplication(input: {
  workspaceId: string;
  jobId: string;
  status?: ApplicationStatus;
  note?: string | null;
  sourceUrl?: string | null;
  salaryMin?: string | null;
  salaryMax?: string | null;
  currency?: string | null;
}) {
  try {
    return await prisma.application.create({
      data: {
        workspaceId: input.workspaceId,
        jobId: input.jobId,
        status: input.status ?? "DISCOVERED",
        note: input.note ?? null,
        sourceUrl: input.sourceUrl ?? null,
        salaryMin: input.salaryMin != null ? new Decimal(input.salaryMin) : null,
        salaryMax: input.salaryMax != null ? new Decimal(input.salaryMax) : null,
        currency: input.currency ?? null,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createApplication" });
  }
}