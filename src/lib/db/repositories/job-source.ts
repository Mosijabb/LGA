/**
 * JobSource repository — workspace-scoped CRUD for job source connectors.
 */

import "server-only";

import { prisma } from "@/lib/db/prisma";
import { Prisma } from "@prisma/client";
import { dbCall, workspaceFilter } from "./base";
import type { DbResult } from "@/lib/db/errors";
import type { JobSource, JobSourceType } from "@prisma/client";

export interface CreateJobSourceInput {
  workspaceId: string;
  kind: JobSourceType;
  name: string;
  config: Record<string, unknown>;
  enabled?: boolean;
}

export interface UpdateJobSourceInput {
  name?: string;
  config?: Record<string, unknown>;
  enabled?: boolean;
  cursor?: string | null;
}

export interface JobSourceListFilters {
  workspaceId: string;
  enabled?: boolean;
  kind?: string;
}

/** List job sources for a workspace, optionally filtered. */
export async function listJobSources(
  filters: JobSourceListFilters
): Promise<DbResult<JobSource[]>> {
  return dbCall(
    () =>
      prisma.jobSource.findMany({
        where: {
          ...workspaceFilter(filters.workspaceId),
          ...(filters.enabled !== undefined ? { enabled: filters.enabled } : {}),
          ...(filters.kind ? { kind: filters.kind } : {}),
        },
        orderBy: { createdAt: "desc" },
      }),
    { operation: "listJobSources", workspaceId: filters.workspaceId }
  );
}

/** Get a single job source by id (workspace-scoped). */
export async function getJobSource(
  workspaceId: string,
  id: string
): Promise<DbResult<JobSource | null>> {
  return dbCall(
    () =>
      prisma.jobSource.findFirst({
        where: { ...workspaceFilter(workspaceId), id },
      }),
    { operation: "getJobSource", workspaceId, sourceId: id }
  );
}

/** Create a new job source. */
export async function createJobSource(
  input: CreateJobSourceInput
): Promise<DbResult<JobSource>> {
  return dbCall(
    () =>
      prisma.jobSource.create({
        data: {
          workspaceId: input.workspaceId,
          kind: input.kind,
          name: input.name,
          config: input.config as unknown as Prisma.InputJsonValue,
          enabled: input.enabled ?? true,
          cursor: null,
        },
      }),
    { operation: "createJobSource", workspaceId: input.workspaceId }
  );
}

/** Update a job source (workspace-scoped). */
export async function updateJobSource(
  workspaceId: string,
  id: string,
  input: UpdateJobSourceInput
): Promise<DbResult<JobSource>> {
  return dbCall(
    () =>
      prisma.jobSource.update({
        where: { ...workspaceFilter(workspaceId), id },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.config !== undefined
            ? { config: input.config as unknown as Prisma.InputJsonValue }
            : {}),
          ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
          ...(input.cursor !== undefined ? { cursor: input.cursor } : {}),
        },
      }),
    { operation: "updateJobSource", workspaceId, sourceId: id }
  );
}

/** Delete a job source (workspace-scoped, cascades to listings). */
export async function deleteJobSource(
  workspaceId: string,
  id: string
): Promise<DbResult<JobSource>> {
  return dbCall(
    () =>
      prisma.jobSource.delete({
        where: { ...workspaceFilter(workspaceId), id },
      }),
    { operation: "deleteJobSource", workspaceId, sourceId: id }
  );
}

/** Update the sync cursor and last synced timestamp for a source. */
export async function updateSourceCursor(
  workspaceId: string,
  id: string,
  cursor: string | null,
  lastSyncedAt: Date
): Promise<DbResult<JobSource>> {
  return dbCall(
    () =>
      prisma.jobSource.update({
        where: { ...workspaceFilter(workspaceId), id },
        data: { cursor, lastSyncedAt },
      }),
    { operation: "updateSourceCursor", workspaceId, sourceId: id }
  );
}