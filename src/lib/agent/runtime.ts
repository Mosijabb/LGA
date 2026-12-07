import "server-only";

import { Decimal } from "@prisma/client/runtime/library";
import { prisma } from "@/lib/db/prisma";
import { executeStructured, type ExecuteOptions, type ExecutionOutcome } from "@/lib/ai/ai-execute";
import {
  createExecution,
  createAttempt,
  updateAttempt,
  finalizeExecution,
  findExecutionById,
  listAttemptsByExecution,
} from "@/lib/db/repositories/executions";
import { createAgentRun } from "@/lib/db/repositories/agent-runs";
import { resolveModelForTask, type TaskName } from "@/lib/model-router/resolve";
import { recordAudit } from "@/lib/db/repositories/audit";
import { logger } from "@/lib/logger";
import { appErrors } from "@/lib/errors/app-error";
import type { ExecutionStatus, AttemptStatus } from "@prisma/client";

const STUCK_AFTER_MS = 10 * 60 * 1000;

/**
 * Executions younger than this are never "recovered" (marked FAILED), whatever
 * the caller asks for: a healthy run can take minutes, and a user must not be
 * able to fail their own in-flight work with `olderThanMs=1`.
 */
export const MIN_RECOVERY_AGE_MS = 5 * 60 * 1000;

export interface StartAgentTaskInput {
  workspaceId: string;
  agentId?: string | null;
  task: TaskName;
  messages: ExecuteOptions["messages"];
  responseSchema: ExecuteOptions["responseSchema"];
  runtimeOverride?: ExecuteOptions["runtimeOverride"];
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
}

export interface AgentTaskAttempt {
  attemptNumber: number;
  modelId: string;
  status: AttemptStatus;
  promptTokens: number | null;
  completionTokens: number | null;
  cost: Decimal | null;
  costBasis: "ACTUAL" | "ESTIMATED" | "UNKNOWN" | null;
  errorSummary: string | null;
  latencyMs: number | null;
}

export interface AgentTaskResult {
  executionId: string;
  agentRunId: string | null;
  status: ExecutionStatus;
  modelId: string | null;
  usedFallback: boolean;
  cost: Decimal | null;
  costBasis: "ACTUAL" | "ESTIMATED" | "UNKNOWN";
  errorSummary: string | null;
  attempts: AgentTaskAttempt[];
}

/**
 * Start (or return an existing) execution and run it to completion.
 *
 * If a PENDING/RUNNING execution already exists for the same agent + task +
 * workspace, it is returned instead of creating a duplicate, which prevents
 * duplicate concurrent runs. The caller can poll `getExecution` for state.
 *
 * The work runs to completion before returning. Use `queueAgentTask` for a
 * fire-and-forget start from an HTTP route handler.
 */
export async function runAgentTask(input: StartAgentTaskInput): Promise<AgentTaskResult> {
  const { workspaceId, agentId, task } = input;

  const existing = await findInProgressExecution(workspaceId, agentId, task);
  if (existing) {
    return executionResultFromRow(existing);
  }

  const traceId = crypto.randomUUID();

  const execution = await createExecution({
    workspaceId,
    agentId: agentId ?? null,
    task,
    requestedModelId: input.runtimeOverride?.modelId ?? null,
    traceId,
  });

  const agentRun = await createAgentRun({
    workspaceId,
    agentId: agentId ?? null,
    jobKind: task,
    input: { traceId },
  });

  await recordAudit({
    action: "EXECUTION_STARTED",
    workspaceId,
    actorUserId: null,
    target: execution.id,
    metadata: { task, agentId: agentId ?? null, traceId },
  });

  return runAttempts(execution, agentRun, input);
}

/** Fire-and-forget entry point used by HTTP route handlers. */
export async function queueAgentTask(input: StartAgentTaskInput): Promise<string> {
  const { workspaceId, agentId, task } = input;

  const existing = await findInProgressExecution(workspaceId, agentId, task);
  if (existing) {
    return existing.id;
  }

  const traceId = crypto.randomUUID();
  const execution = await createExecution({
    workspaceId,
    agentId: agentId ?? null,
    task,
    requestedModelId: input.runtimeOverride?.modelId ?? null,
    traceId,
  });

  const agentRun = await createAgentRun({
    workspaceId,
    agentId: agentId ?? null,
    jobKind: task,
    input: { traceId },
  });

  await recordAudit({
    action: "EXECUTION_STARTED",
    workspaceId,
    actorUserId: null,
    target: execution.id,
    metadata: { task, agentId: agentId ?? null, traceId },
  });

  // Process in the background; the HTTP response is not held open. The
  // execution row is durable so a recovery pass can reconcile it if the
  // process restarts before completion.
  void runAttempts(execution, agentRun, input).catch((error) => {
    logger.error("agent.queue.background_failed", {
      executionId: execution.id,
      error: error instanceof Error ? error.message : String(error),
    });
  });

  return execution.id;
}

/** Pause an agent: no new executions may start while paused. */
export async function pauseAgent(workspaceId: string, agentId: string): Promise<void> {
  const agent = await prisma.agent.findFirst({ where: { id: agentId, workspaceId } });
  if (!agent) {
    throw appErrors.notFound("Agent not found.");
  }
  await prisma.agent.update({
    where: { id: agentId },
    data: { status: "PAUSED" },
  });
  await recordAudit({
    action: "UPDATED",
    workspaceId,
    target: agentId,
    metadata: { change: "agent paused" },
  });
}

/** Resume a paused agent. */
export async function resumeAgent(workspaceId: string, agentId: string): Promise<void> {
  const agent = await prisma.agent.findFirst({ where: { id: agentId, workspaceId } });
  if (!agent) {
    throw appErrors.notFound("Agent not found.");
  }
  await prisma.agent.update({
    where: { id: agentId },
    data: { status: "ACTIVE" },
  });
  await recordAudit({
    action: "UPDATED",
    workspaceId,
    target: agentId,
    metadata: { change: "agent resumed" },
  });
}

/**
 * Stop (cancel) an in-flight execution. No further attempts are made and the
 * execution is marked CANCELLED. An in-flight attempt completes (its result is
 * discarded) but the durable record reflects cancellation.
 */
export async function stopAgentExecution(workspaceId: string, executionId: string): Promise<void> {
  const execution = await findExecutionById(executionId);
  if (!execution || execution.workspaceId !== workspaceId) {
    throw appErrors.notFound("Execution not found.");
  }
  if (execution.status !== "PENDING" && execution.status !== "RUNNING") {
    return; // already terminal
  }
  await finalizeExecution(executionId, {
    status: "CANCELLED",
    errorSummary: "Execution cancelled by the user.",
    finishedAt: new Date(),
  });
  await recordAudit({
    action: "EXECUTION_FINISHED",
    workspaceId,
    target: executionId,
    metadata: { status: "CANCELLED" },
  });
}

/** Get an execution with its attempts (workspace-scoped). */
export async function getExecution(workspaceId: string, executionId: string) {
  const execution = await findExecutionById(executionId);
  if (!execution || execution.workspaceId !== workspaceId) {
    return null;
  }
  const attempts = await listAttemptsByExecution(executionId);
  return { execution, attempts };
}

/** List executions for a workspace, optionally scoped to an agent. */
export async function listExecutions(workspaceId: string, options?: { agentId?: string; limit?: number }) {
  return prisma.agentExecution.findMany({
    where: {
      workspaceId,
      ...(options?.agentId ? { agentId: options.agentId } : {}),
    },
    orderBy: { startedAt: "desc" },
    take: options?.limit ?? 50,
  });
}

/**
 * Recover executions left in PENDING/RUNNING after an application restart.
 * Marks them FAILED (never deletes) so they can be inspected and restarted.
 *
 * Scoped to one workspace: a request may only fail its own workspace's
 * executions, never another tenant's.
 */
export async function recoverStuckExecutions(options: {
  workspaceId: string;
  olderThanMs?: number;
}): Promise<Array<{ id: string; task: string }>> {
  const olderThanMs = Math.max(options.olderThanMs ?? STUCK_AFTER_MS, MIN_RECOVERY_AGE_MS);
  const cutoff = new Date(Date.now() - olderThanMs);

  const stuck = await prisma.agentExecution.findMany({
    where: {
      workspaceId: options.workspaceId,
      status: { in: ["PENDING", "RUNNING"] as const },
      startedAt: { lt: cutoff },
    },
  });

  const recovered: Array<{ id: string; task: string }> = [];
  for (const execution of stuck) {
    await finalizeExecution(execution.id, {
      status: "FAILED",
      errorSummary: "Execution interrupted: the process handling it restarted before it completed.",
      finishedAt: new Date(),
    });
    await recordAudit({
      action: "EXECUTION_FINISHED",
      workspaceId: execution.workspaceId,
      target: execution.id,
      metadata: { status: "FAILED", reason: "stuck_after_restart", task: execution.task },
    });
    recovered.push({ id: execution.id, task: execution.task });
    logger.warn("agent.recovery.marked_failed", {
      executionId: execution.id,
      task: execution.task,
      previousStatus: execution.status,
    });
  }
  return recovered;
}

// ---------------------------------------------------------------------------
// Internal
// ---------------------------------------------------------------------------

async function findInProgressExecution(
  workspaceId: string,
  agentId: string | undefined | null,
  task: string
) {
  return prisma.agentExecution.findFirst({
    where: {
      workspaceId,
      ...(agentId ? { agentId } : {}),
      task,
      status: { in: ["PENDING", "RUNNING"] as const },
    },
    orderBy: { startedAt: "desc" },
  });
}

async function runAttempts(
  execution: { id: string; workspaceId: string; task: string; agentId: string | null },
  agentRun: { id: string },
  input: StartAgentTaskInput
): Promise<AgentTaskResult> {
  const { workspaceId, agentId, task } = input;
  const executionId = execution.id;

  await finalizeExecution(executionId, {
    status: "RUNNING",
    finishedAt: new Date(),
  });

  const selection = await resolveModelForTask({
    workspaceId,
    task,
    agentId: agentId ?? undefined,
    runtimeOverride: input.runtimeOverride,
  });

  const modelIds = selection.modelIds;
  const attempts: AgentTaskAttempt[] = [];
  let lastError: Error | null = null;

  for (let index = 0; index < modelIds.length; index++) {
    // noUncheckedIndexedAccess makes this `string | undefined`, but the index
    // is always in range here.
    const modelId = modelIds[index]!;
    const attemptNumber = index + 1;

    const current = await findExecutionById(executionId);
    if (current?.status === "CANCELLED") {
      return cancellationResult(executionId, agentRun.id, attempts);
    }

    const attempt = await createAttempt({
      executionId,
      attemptNumber,
      modelId,
      status: "PENDING",
    });

    const startedAt = Date.now();
    let outcome: ExecutionOutcome<unknown> | null = null;
    let errorSummary: string | null = null;

    try {
      outcome = await executeStructured({
        workspaceId,
        task,
        agentId: agentId ?? null,
        agentRunId: agentRun.id,
        executionId,
        messages: input.messages,
        responseSchema: input.responseSchema,
        runtimeOverride: {
          providerAccountId: selection.providerAccountId,
          modelId,
          fallbacks: [],
        },
        temperature: input.temperature,
        maxTokens: input.maxTokens,
        timeoutMs: input.timeoutMs,
      });
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      errorSummary = lastError.message;
      logger.warn("agent.attempt_failed", {
        executionId,
        attemptNumber,
        modelId,
        error: errorSummary,
      });
    }

    const currentAfter = await findExecutionById(executionId);
    if (currentAfter?.status === "CANCELLED") {
      await updateAttempt(attempt.id, { status: "SKIPPED", errorSummary: "Execution cancelled." });
      return cancellationResult(executionId, agentRun.id, attempts);
    }

    const latencyMs = Date.now() - startedAt;

    if (outcome) {
      await updateAttempt(attempt.id, {
        status: "SUCCEEDED",
        promptTokens: outcome.promptTokens,
        completionTokens: outcome.completionTokens,
        totalTokens:
          outcome.promptTokens != null && outcome.completionTokens != null
            ? outcome.promptTokens + outcome.completionTokens
            : null,
        cost: outcome.cost ?? null,
        costBasis: outcome.costBasis,
        latencyMs,
      });

      await finalizeExecution(executionId, {
        status: "SUCCEEDED",
        actualModelId: modelId,
        promptTokens: outcome.promptTokens ?? null,
        completionTokens: outcome.completionTokens ?? null,
        totalTokens:
          outcome.promptTokens != null && outcome.completionTokens != null
            ? outcome.promptTokens + outcome.completionTokens
            : null,
        cost: outcome.cost ?? null,
        costBasis: outcome.costBasis,
        usedFallback: index > 0,
        finishedAt: new Date(),
      });

      await recordAudit({
        action: "EXECUTION_FINISHED",
        workspaceId,
        target: executionId,
        metadata: {
          status: "SUCCEEDED",
          modelId,
          usedFallback: index > 0,
          attempts: attempts.length + 1,
        },
      });

      attempts.push({
        attemptNumber,
        modelId,
        status: "SUCCEEDED",
        promptTokens: outcome.promptTokens,
        completionTokens: outcome.completionTokens,
        cost: outcome.cost ?? null,
        costBasis: outcome.costBasis,
        errorSummary: null,
        latencyMs,
      });

      return {
        executionId,
        agentRunId: agentRun.id,
        status: "SUCCEEDED",
        modelId,
        usedFallback: index > 0,
        cost: outcome.cost ?? null,
        costBasis: outcome.costBasis,
        errorSummary: null,
        attempts,
      };
    }

    await updateAttempt(attempt.id, {
      status: "FAILED",
      errorSummary,
      latencyMs,
    });

    attempts.push({
      attemptNumber,
      modelId,
      status: "FAILED",
      promptTokens: null,
      completionTokens: null,
      cost: null,
      costBasis: null,
      errorSummary,
      latencyMs,
    });
  }

  await finalizeExecution(executionId, {
    status: "FAILED",
    actualModelId: modelIds[modelIds.length - 1] ?? null,
    errorSummary: lastError?.message ?? "All model attempts failed.",
    usedFallback: modelIds.length > 1,
    finishedAt: new Date(),
  });

  await recordAudit({
    action: "EXECUTION_FINISHED",
    workspaceId,
    target: executionId,
    metadata: { status: "FAILED", attempts: attempts.length, error: lastError?.message },
  });

  return {
    executionId,
    agentRunId: agentRun.id,
    status: "FAILED",
    modelId: modelIds[modelIds.length - 1] ?? null,
    usedFallback: modelIds.length > 1,
    cost: null,
    costBasis: "UNKNOWN",
    errorSummary: lastError?.message ?? "All model attempts failed.",
    attempts,
  };
}

async function cancellationResult(
  executionId: string,
  agentRunId: string,
  attempts: AgentTaskAttempt[]
): Promise<AgentTaskResult> {
  return {
    executionId,
    agentRunId,
    status: "CANCELLED",
    modelId: null,
    usedFallback: false,
    cost: null,
    costBasis: "UNKNOWN",
    errorSummary: "Execution cancelled by the user.",
    attempts,
  };
}

function executionResultFromRow(row: { id: string }): AgentTaskResult {
  return {
    executionId: row.id,
    agentRunId: null,
    status: "RUNNING" as ExecutionStatus,
    modelId: null,
    usedFallback: false,
    cost: null,
    costBasis: "UNKNOWN",
    errorSummary: null,
    attempts: [],
  };
}
