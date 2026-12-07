// ---------------------------------------------------------------------------
// Search profiles & runs repository
// ---------------------------------------------------------------------------
// Workspaces own search profiles and the runs that execute them. Runs are
// durable so the UI can poll progress and the agent dashboard can show history.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";
import type { JobRunStatus, JobRunFailureKind, SearchRunItemStatus } from "@prisma/client";

export interface CreateSearchProfileInput {
  workspaceId: string;
  name: string;
  description?: string | null;
  query?: string | null;
  keywords?: string[];
  skills?: string[];
  companies?: string[];
  locations?: string[];
  countries?: string[];
  remote?: "REMOTE" | "HYBRID" | "ON_SITE" | "ANY";
  employmentTypes?: string[];
  seniority?: string | null;
  minSalary?: string | null;
  maxSalary?: string | null;
  salaryCurrency?: string | null;
  salaryPeriod?: string | null;
  industry?: string | null;
  publicationDays?: number;
  visaSponsorship?: boolean | null;
  priority?: number;
  includeOnlyMatchesAbove?: number;
  sortBy?: string;
  sourceIds?: string[];
}

export async function createSearchProfile(input: CreateSearchProfileInput) {
  try {
    return await prisma.jobSearchProfile.create({
      data: {
        workspaceId: input.workspaceId,
        name: input.name,
        description: input.description ?? null,
        query: input.query ?? null,
        keywords: input.keywords ?? [],
        skills: input.skills ?? [],
        companies: input.companies ?? [],
        locations: input.locations ?? [],
        countries: input.countries ?? [],
        remote: (input.remote ?? "ANY") as never,
        employmentTypes: (input.employmentTypes ?? []) as never,
        seniority: input.seniority ?? null,
        minSalary: input.minSalary != null ? input.minSalary : null,
        maxSalary: input.maxSalary != null ? input.maxSalary : null,
        salaryCurrency: input.salaryCurrency ?? null,
        salaryPeriod: input.salaryPeriod ?? null,
        industry: input.industry ?? null,
        publicationDays: input.publicationDays ?? 30,
        visaSponsorship: input.visaSponsorship ?? null,
        priority: input.priority ?? 2,
        includeOnlyMatchesAbove: input.includeOnlyMatchesAbove ?? 0,
        sortBy: input.sortBy ?? "RELEVANCE",
        sourceIds: input.sourceIds ?? [],
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createSearchProfile" });
  }
}

export async function listSearchProfiles(workspaceId: string) {
  try {
    return await prisma.jobSearchProfile.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
    });
  } catch (error) {
    throw toDbError(error, { operation: "listSearchProfiles" });
  }
}

export async function updateSearchProfile(workspaceId: string, id: string, patch: Record<string, unknown>) {
  try {
    return await prisma.jobSearchProfile.update({ where: { id, workspaceId }, data: patch as never });
  } catch (error) {
    throw toDbError(error, { operation: "updateSearchProfile" });
  }
}

export async function deleteSearchProfile(workspaceId: string, id: string) {
  try {
    await prisma.jobSearchProfile.delete({ where: { id, workspaceId } });
  } catch (error) {
    throw toDbError(error, { operation: "deleteSearchProfile" });
  }
}

export async function createSearchRun(input: {
  workspaceId: string;
  profileId?: string | null;
  trigger: string;
  agentRunId?: string | null;
}) {
  try {
    return await prisma.searchRun.create({
      data: {
        workspaceId: input.workspaceId,
        profileId: input.profileId ?? null,
        trigger: input.trigger,
        agentRunId: input.agentRunId ?? null,
        status: "QUEUED",
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createSearchRun" });
  }
}

export async function updateSearchRun(
  id: string,
  patch: {
    status?: JobRunStatus;
    discovered?: number;
    newListings?: number;
    matched?: number;
    saved?: number;
    totalItems?: number;
    processedItems?: number;
    failedItems?: number;
    sourceResults?: unknown;
    failureKind?: JobRunFailureKind;
    errorSummary?: string | null;
    startedAt?: Date | null;
    finishedAt?: Date | null;
    durationMs?: number | null;
  }
) {
  try {
    return await prisma.searchRun.update({ where: { id }, data: patch as never });
  } catch (error) {
    throw toDbError(error, { operation: "updateSearchRun" });
  }
}

export async function listSearchRuns(workspaceId: string, limit = 50) {
  try {
    return await prisma.searchRun.findMany({ where: { workspaceId }, orderBy: { createdAt: "desc" }, take: limit });
  } catch (error) {
    throw toDbError(error, { operation: "listSearchRuns" });
  }
}

export async function createSearchRunItem(input: {
  runId: string;
  sourceId?: string | null;
  jobId?: string | null;
  status?: SearchRunItemStatus;
  error?: string | null;
}) {
  try {
    return await prisma.searchRunItem.create({
      data: {
        runId: input.runId,
        sourceId: input.sourceId ?? null,
        jobId: input.jobId ?? null,
        status: input.status ?? "PENDING",
        error: input.error ?? null,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createSearchRunItem" });
  }
}

export async function updateSearchRunItem(id: string, patch: { status?: SearchRunItemStatus; error?: string | null; jobId?: string | null }) {
  try {
    return await prisma.searchRunItem.update({ where: { id }, data: patch as never });
  } catch (error) {
    throw toDbError(error, { operation: "updateSearchRunItem" });
  }
}

export async function listSearchRunItems(runId: string) {
  try {
    return await prisma.searchRunItem.findMany({ where: { runId }, orderBy: { createdAt: "asc" } });
  } catch (error) {
    throw toDbError(error, { operation: "listSearchRunItems" });
  }
}

export async function getSearchRun(id: string) {
  try {
    return await prisma.searchRun.findUnique({ where: { id }, include: { items: true, profile: true } });
  } catch (error) {
    throw toDbError(error, { operation: "getSearchRun" });
  }
}
