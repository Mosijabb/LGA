// ---------------------------------------------------------------------------
// Execution & attempt repository
// ---------------------------------------------------------------------------
// An execution is one run; an attempt is a single model call within it. Attempts
// are numbered and each carries its own model, tokens, cost and basis, so the
// full sequence (including fallbacks) is reconstructable. Monetary values are
// written as `Prisma.Decimal` (never JS floats) with an explicit basis.
import "server-only";

import { Decimal } from "@prisma/client/runtime/library";
import { Prisma } from "@prisma/client";
import type { AttemptStatus, CostBasis, ExecutionStatus } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";

export interface CreateAttemptInput {
  executionId: string;
  attemptNumber: number;
  modelId: string;
  status?: AttemptStatus;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
  /** Exact cost; only set when the basis is known. */
  cost?: Decimal | null;
  costBasis?: CostBasis;
  /** Provider-reported cost kept verbatim as a string when available. */
  providerCostString?: string | null;
  /** Catalog pricing snapshot (string rates) used for ESTIMATED costs. */
  pricingSnapshot?: Prisma.InputJsonValue | null;
  latencyMs?: number | null;
  errorSummary?: string | null;
}

export async function createExecution(input: {
  workspaceId: string;
  agentId?: string | null;
  task: string;
  requestedModelId?: string | null;
  traceId?: string | null;
}) {
  try {
    return await prisma.agentExecution.create({
      data: {
        workspaceId: input.workspaceId,
        agentId: input.agentId ?? null,
        task: input.task,
        requestedModelId: input.requestedModelId ?? null,
        traceId: input.traceId ?? null,
        status: "PENDING",
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createExecution" });
  }
}

export async function createAttempt(input: CreateAttemptInput) {
  try {
    return await prisma.executionAttempt.create({
      data: {
        executionId: input.executionId,
        attemptNumber: input.attemptNumber,
        modelId: input.modelId,
        status: input.status ?? "PENDING",
        promptTokens: input.promptTokens ?? null,
        completionTokens: input.completionTokens ?? null,
        totalTokens: input.totalTokens ?? null,
        cost: input.cost ?? null,
        costBasis: input.costBasis ?? "UNKNOWN",
        providerCostString: input.providerCostString ?? null,
        pricingSnapshot: input.pricingSnapshot ?? undefined,
        latencyMs: input.latencyMs ?? null,
        errorSummary: input.errorSummary ?? null,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createAttempt" });
  }
}

export async function updateAttempt(
  attemptId: string,
  patch: {
    status?: AttemptStatus;
    promptTokens?: number | null;
    completionTokens?: number | null;
    totalTokens?: number | null;
    cost?: Decimal | null;
    costBasis?: CostBasis;
    providerCostString?: string | null;
    pricingSnapshot?: Prisma.InputJsonValue;
    latencyMs?: number | null;
    errorSummary?: string | null;
    finishedAt?: Date | null;
  }
) {
  try {
    return await prisma.executionAttempt.update({ where: { id: attemptId }, data: patch });
  } catch (error) {
    throw toDbError(error, { operation: "updateAttempt" });
  }
}

export async function finalizeExecution(
  executionId: string,
  patch: {
    status: ExecutionStatus;
    actualModelId?: string | null;
    promptTokens?: number | null;
    completionTokens?: number | null;
    totalTokens?: number | null;
    cost?: Decimal | null;
    costBasis?: CostBasis;
    usedFallback?: boolean;
    errorSummary?: string | null;
    finishedAt?: Date;
  }
) {
  try {
    return await prisma.agentExecution.update({
      where: { id: executionId },
      data: {
        status: patch.status,
        actualModelId: patch.actualModelId ?? null,
        promptTokens: patch.promptTokens ?? null,
        completionTokens: patch.completionTokens ?? null,
        totalTokens: patch.totalTokens ?? null,
        cost: patch.cost ?? null,
        costBasis: patch.costBasis ?? "UNKNOWN",
        usedFallback: patch.usedFallback ?? false,
        errorSummary: patch.errorSummary ?? null,
        finishedAt: patch.finishedAt ?? new Date(),
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "finalizeExecution" });
  }
}

export async function listAttemptsByExecution(executionId: string) {
  try {
    return await prisma.executionAttempt.findMany({
      where: { executionId },
      orderBy: { attemptNumber: "asc" },
    });
  } catch (error) {
    throw toDbError(error, { operation: "listAttemptsByExecution" });
  }
}

export async function findExecutionById(executionId: string) {
  try {
    return await prisma.agentExecution.findUnique({ where: { id: executionId } });
  } catch (error) {
    throw toDbError(error, { operation: "findExecutionById" });
  }
}