// ---------------------------------------------------------------------------
// Agent runs, usage ledger & CV versions
// ---------------------------------------------------------------------------
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";
import { Decimal } from "@prisma/client/runtime/library";

export async function createAgentRun(input: {
  workspaceId: string;
  agentId?: string | null;
  jobKind: string;
  input?: unknown;
}) {
  try {
    return await prisma.agentRun.create({
      data: {
        workspaceId: input.workspaceId,
        agentId: input.agentId ?? null,
        jobKind: input.jobKind,
        inputJson: (input.input ?? {}) as object,
        status: "QUEUED",
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createAgentRun" });
  }
}

export async function updateAgentRun(
  id: string,
  patch: {
    status?: "QUEUED" | "RUNNING" | "SUCCEEDED" | "FAILED" | "CANCELLED";
    currentStep?: string | null;
    progressJson?: unknown;
    outputJson?: unknown;
    errorSummary?: string | null;
    discovered?: number;
    matched?: number;
    saved?: number;
    startedAt?: Date | null;
    finishedAt?: Date | null;
  }
) {
  try {
    return await prisma.agentRun.update({ where: { id }, data: patch as never });
  } catch (error) {
    throw toDbError(error, { operation: "updateAgentRun" });
  }
}

export async function listAgentRuns(workspaceId: string, limit = 50) {
  try {
    return await prisma.agentRun.findMany({ where: { workspaceId }, orderBy: { createdAt: "desc" }, take: limit });
  } catch (error) {
    throw toDbError(error, { operation: "listAgentRuns" });
  }
}

export async function getAgentRun(id: string) {
  try {
    return await prisma.agentRun.findUnique({ where: { id } });
  } catch (error) {
    throw toDbError(error, { operation: "getAgentRun" });
  }
}

/** Record one model invocation's usage and cost (exact decimal). */
export async function recordUsage(input: {
  workspaceId: string;
  agentRunId?: string | null;
  executionId?: string | null;
  provider: string;
  modelId: string;
  task: string;
  promptTokens?: number | null;
  completionTokens?: number | null;
  cost?: Decimal | null;
  costBasis: "ACTUAL" | "ESTIMATED" | "UNKNOWN";
}) {
  try {
    return await prisma.usageRecord.create({
      data: {
        workspaceId: input.workspaceId,
        agentRunId: input.agentRunId ?? null,
        executionId: input.executionId ?? null,
        provider: input.provider,
        modelId: input.modelId,
        task: input.task,
        promptTokens: input.promptTokens ?? null,
        completionTokens: input.completionTokens ?? null,
        cost: input.cost ?? null,
        costBasis: input.costBasis,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "recordUsage" });
  }
}

// --- CV versions -------------------------------------------------------------

export async function createCvVersion(input: {
  workspaceId: string;
  masterCvId: string;
  jobId?: string | null;
  content: string;
  changes?: unknown[];
  edits?: unknown[];
}) {
  try {
    return await prisma.cvVersion.create({
      data: {
        workspaceId: input.workspaceId,
        masterCvId: input.masterCvId,
        jobId: input.jobId ?? null,
        content: input.content,
        changesJson: (input.changes ?? []) as object,
        editsJson: (input.edits ?? []) as object,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createCvVersion" });
  }
}

export async function listCvVersions(workspaceId: string, jobId?: string) {
  try {
    return await prisma.cvVersion.findMany({
      where: { workspaceId, ...(jobId ? { jobId } : {}) },
      orderBy: { createdAt: "desc" },
    });
  } catch (error) {
    throw toDbError(error, { operation: "listCvVersions" });
  }
}

export async function updateCvVersion(
  id: string,
  workspaceId: string,
  patch: { content?: string; approved?: boolean; status?: "DRAFT" | "IN_REVIEW" | "APPROVED" | "EXPORTED"; edits?: unknown[] }
) {
  try {
    return await prisma.cvVersion.update({
      where: { id, workspaceId },
      data: {
        ...(patch.content !== undefined ? { content: patch.content } : {}),
        ...(patch.approved !== undefined ? { approved: patch.approved, approvedAt: patch.approved ? new Date() : null } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.edits !== undefined ? { editsJson: patch.edits as object } : {}),
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "updateCvVersion" });
  }
}
