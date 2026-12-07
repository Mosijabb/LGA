/**
 * JobListing repository — workspace-scoped CRUD for canonical job listings.
 */

import "server-only";

import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@prisma/client";
import { dbCall, workspaceFilter } from "./base";
import type { DbResult } from "@/lib/db/errors";
import type { JobListing, JobListingStatus } from "@prisma/client";

export interface CreateJobListingInput {
  workspaceId: string;
  sourceId: string;
  externalId?: string | null;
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
  status?: JobListingStatus;
}

export interface JobListingListFilters {
  workspaceId: string;
  status?: JobListingStatus;
  sourceId?: string;
  limit?: number;
  offset?: number;
}

/** List job listings for a workspace with optional filters and pagination. */
export async function listJobListings(
  filters: JobListingListFilters
): Promise<DbResult<{ listings: JobListing[]; total: number }>> {
  return dbCall(
    async () => {
      const where: Record<string, unknown> = {
        ...workspaceFilter(filters.workspaceId),
      };
      if (filters.status) where.status = filters.status;
      if (filters.sourceId) where.sourceId = filters.sourceId;

      const [listings, total] = await Promise.all([
        prisma.jobListing.findMany({
          where,
          orderBy: { lastSeenAt: "desc" },
          take: filters.limit,
          skip: filters.offset,
        }),
        prisma.jobListing.count({ where }),
      ]);
      return { listings, total };
    },
    { operation: "listJobListings", workspaceId: filters.workspaceId }
  );
}

/**
 * List job listings by an explicit set of ids (workspace-scoped).
 *
 * Use this instead of listing a page and filtering in memory: the database
 * returns exactly the requested rows, so callers never fetch jobs they do not
 * need. Empty input short-circuits without a query.
 */
export async function listJobListingsByIds(
  workspaceId: string,
  ids: string[]
): Promise<DbResult<JobListing[]>> {
  return dbCall(
    async () => {
      if (ids.length === 0) return [];
      return prisma.jobListing.findMany({
        where: { ...workspaceFilter(workspaceId), id: { in: ids } },
        orderBy: { lastSeenAt: "desc" },
      });
    },
    { operation: "listJobListingsByIds", workspaceId, count: ids.length }
  );
}

/** Get a single job listing by id (workspace-scoped). */
export async function getJobListing(
  workspaceId: string,
  id: string
): Promise<DbResult<JobListing | null>> {
  return dbCall(
    () =>
      prisma.jobListing.findFirst({
        where: { ...workspaceFilter(workspaceId), id },
      }),
    { operation: "getJobListing", workspaceId, listingId: id }
  );
}

/** Create a new job listing. */
export async function createJobListing(
  input: CreateJobListingInput
): Promise<DbResult<JobListing>> {
  return dbCall(
    () =>
      prisma.jobListing.create({
        data: {
          workspaceId: input.workspaceId,
          sourceId: input.sourceId,
          externalId: input.externalId ?? null,
          sourceUrl: input.sourceUrl,
          title: input.title,
          company: input.company,
          location: input.location ?? null,
          employmentType: input.employmentType ?? null,
          salaryRaw: input.salaryRaw ?? null,
          salaryMin: input.salaryMin != null ? String(input.salaryMin) : null,
          salaryMax: input.salaryMax != null ? String(input.salaryMax) : null,
          currency: input.currency ?? null,
          isRemote: input.isRemote ?? null,
          contentHash: input.contentHash,
          rawPayload: (input.rawPayload ?? {}) as unknown as Prisma.InputJsonValue,
          status: input.status ?? "NEW",
        },
      }),
    { operation: "createJobListing", workspaceId: input.workspaceId }
  );
}

/** Update a job listing (workspace-scoped). */
export async function updateJobListing(
  workspaceId: string,
  id: string,
  input: Partial<CreateJobListingInput>
): Promise<DbResult<JobListing>> {
  return dbCall(
    () =>
      prisma.jobListing.update({
        where: { ...workspaceFilter(workspaceId), id },
        data: {
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.company !== undefined ? { company: input.company } : {}),
          ...(input.location !== undefined ? { location: input.location } : {}),
          ...(input.employmentType !== undefined
            ? { employmentType: input.employmentType }
            : {}),
          ...(input.salaryRaw !== undefined ? { salaryRaw: input.salaryRaw } : {}),
          ...(input.salaryMin !== undefined
            ? { salaryMin: String(input.salaryMin) }
            : {}),
          ...(input.salaryMax !== undefined
            ? { salaryMax: String(input.salaryMax) }
            : {}),
          ...(input.currency !== undefined ? { currency: input.currency } : {}),
          ...(input.isRemote !== undefined ? { isRemote: input.isRemote } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.rawPayload !== undefined
            ? {
                rawPayload: input.rawPayload as unknown as Prisma.InputJsonValue,
              }
            : {}),
          lastSeenAt: new Date(),
        },
      }),
    { operation: "updateJobListing", workspaceId, listingId: id }
  );
}

/** Delete a job listing (workspace-scoped). */
export async function deleteJobListing(
  workspaceId: string,
  id: string
): Promise<DbResult<JobListing>> {
  return dbCall(
    () =>
      prisma.jobListing.delete({
        where: { ...workspaceFilter(workspaceId), id },
      }),
    { operation: "deleteJobListing", workspaceId, listingId: id }
  );
}

/** Upsert a job listing by (sourceId, externalId) — idempotent ingestion. */
export async function upsertJobListing(
  workspaceId: string,
  sourceId: string,
  input: Omit<CreateJobListingInput, "workspaceId" | "sourceId"> & {
    sourceId: string;
  }
): Promise<DbResult<{ listing: JobListing; created: boolean }>> {
  return dbCall(
    async () => {
      const bySourceId = input.externalId
        ? await prisma.jobListing.findFirst({
            where: {
              ...workspaceFilter(workspaceId),
              sourceId: input.sourceId,
              externalId: input.externalId,
            },
          })
        : null;

      // Fingerprint match (company + title core + city, see search/fingerprint.ts).
      // A posting with an external id only merges with a listing from ANOTHER
      // source: two ids from the same source are two real postings.
      const byFingerprint = bySourceId
        ? null
        : await prisma.jobListing.findFirst({
            where: {
              ...workspaceFilter(workspaceId),
              contentHash: input.contentHash,
              ...(input.externalId ? { sourceId: { not: input.sourceId } } : {}),
            },
            orderBy: { firstSeenAt: "asc" },
          });

      if (byFingerprint && byFingerprint.sourceId !== input.sourceId) {
        // Seen again on a different source: keep the first source's data and
        // only mark it as still listed. The caller links this source via JobSourceRef.
        const touched = await prisma.jobListing.update({
          where: { id: byFingerprint.id },
          data: { lastSeenAt: new Date() },
        });
        return { listing: touched, created: false };
      }

      const existing = bySourceId ?? byFingerprint;
      if (existing) {
        const updated = await prisma.jobListing.update({
          where: { id: existing.id },
          data: {
            ...(input.title !== undefined ? { title: input.title } : {}),
            ...(input.company !== undefined ? { company: input.company } : {}),
            ...(input.location !== undefined ? { location: input.location } : {}),
            ...(input.employmentType !== undefined
              ? { employmentType: input.employmentType }
              : {}),
            ...(input.salaryRaw !== undefined ? { salaryRaw: input.salaryRaw } : {}),
            ...(input.salaryMin !== undefined
              ? { salaryMin: String(input.salaryMin) }
              : {}),
            ...(input.salaryMax !== undefined
              ? { salaryMax: String(input.salaryMax) }
              : {}),
            ...(input.currency !== undefined ? { currency: input.currency } : {}),
            ...(input.isRemote !== undefined ? { isRemote: input.isRemote } : {}),
            ...(input.rawPayload !== undefined
              ? {
                  rawPayload: input.rawPayload as unknown as Prisma.InputJsonValue,
                }
              : {}),
            // Rows stored before the fingerprint existed get it on their next sighting.
            contentHash: input.contentHash,
            lastSeenAt: new Date(),
          },
        });
        return { listing: updated, created: false };
      }

      const created = await prisma.jobListing.create({
        data: {
          workspaceId,
          sourceId: input.sourceId,
          externalId: input.externalId ?? null,
          sourceUrl: input.sourceUrl,
          title: input.title,
          company: input.company,
          location: input.location ?? null,
          employmentType: input.employmentType ?? null,
          salaryRaw: input.salaryRaw ?? null,
          salaryMin: input.salaryMin != null ? String(input.salaryMin) : null,
          salaryMax: input.salaryMax != null ? String(input.salaryMax) : null,
          currency: input.currency ?? null,
          isRemote: input.isRemote ?? null,
          contentHash: input.contentHash,
          rawPayload: (input.rawPayload ?? {}) as unknown as Prisma.InputJsonValue,
          status: "NEW",
        },
      });
      return { listing: created, created: true };
    },
    { operation: "upsertJobListing", workspaceId, sourceId }
  );
}