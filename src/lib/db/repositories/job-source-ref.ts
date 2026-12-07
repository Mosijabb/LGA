// ---------------------------------------------------------------------------
// JobSourceRef repository — workspace-scoped CRUD for job provenance links
// ---------------------------------------------------------------------------
// A JobSourceRef links a canonical JobListing to a specific source that
// discovered it. One job can have many sources (e.g., same job posted on
// Greenhouse and Lever). The unique key is (sourceId, externalId) so the same
// source cannot create duplicate refs for the same external posting.
//
// All queries are workspace-scoped. The repository never exposes cross-tenant data.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { dbCall } from "./base";
import type { DbResult } from "@/lib/db/errors";
import type { JobSourceRef } from "@prisma/client";

export interface CreateJobSourceRefInput {
  workspaceId: string;
  jobId: string;
  sourceId: string;
  externalId?: string | null;
  url: string;
  rawPayload?: Record<string, unknown> | null;
}

/**
 * Create a JobSourceRef, or update the existing one (by sourceId+externalId).
 * Returns the ref and a boolean indicating whether it was newly created.
 *
 * This is the primary ingestion path: when a source discovers a job, we upsert
 * the JobSourceRef. If the job already exists (found via canonical dedupe),
 * we still create the ref to link the new source to the existing JobListing.
 */
export async function upsertJobSourceRef(
  input: CreateJobSourceRefInput
): Promise<DbResult<{ ref: JobSourceRef; created: boolean }>> {
  return dbCall(async () => {
    // If externalId is provided, try to find existing ref by the unique key
    let existing: JobSourceRef | null = null;
    if (input.externalId) {
      existing = await prisma.jobSourceRef.findFirst({
        where: {
          workspaceId: input.workspaceId,
          sourceId: input.sourceId,
          externalId: input.externalId,
        },
      });
    }

    if (existing) {
      // Update lastSeenAt to show this source still sees the job
      const updated = await prisma.jobSourceRef.update({
        where: { id: existing.id },
        data: { lastSeenAt: new Date() },
      });
      return { ref: updated, created: false };
    }

    // No existing ref — create a new one
    const created = await prisma.jobSourceRef.create({
      data: {
        workspaceId: input.workspaceId,
        jobId: input.jobId,
        sourceId: input.sourceId,
        externalId: input.externalId ?? null,
        url: input.url,
        rawPayload: (input.rawPayload ?? {}) as object,
        firstSeenAt: new Date(),
        lastSeenAt: new Date(),
      },
    });
    return { ref: created, created: true };
  }, { operation: "upsertJobSourceRef", workspaceId: input.workspaceId, jobId: input.jobId });
}

/**
 * Get all source refs for a job, ordered by firstSeenAt (oldest first).
 */
export async function listJobSourceRefsByJob(
  workspaceId: string,
  jobId: string
): Promise<DbResult<JobSourceRef[]>> {
  return dbCall(
    () =>
      prisma.jobSourceRef.findMany({
        where: { ...{ workspaceId }, jobId },
        orderBy: { firstSeenAt: "asc" },
      }),
    { operation: "listJobSourceRefsByJob", workspaceId, jobId }
  );
}

/**
 * Get a single JobSourceRef by id (workspace-scoped).
 */
export async function getJobSourceRef(
  workspaceId: string,
  refId: string
): Promise<DbResult<JobSourceRef | null>> {
  return dbCall(
    () =>
      prisma.jobSourceRef.findFirst({
        where: { workspaceId, id: refId },
      }),
    { operation: "getJobSourceRef", workspaceId, refId }
  );
}

/**
 * Delete a JobSourceRef (workspace-scoped).
 */
export async function deleteJobSourceRef(
  workspaceId: string,
  refId: string
): Promise<DbResult<JobSourceRef>> {
  return dbCall(
    () =>
      prisma.jobSourceRef.delete({
        where: { workspaceId, id: refId },
      }),
    { operation: "deleteJobSourceRef", workspaceId, refId }
  );
}

export type { JobSourceRef };