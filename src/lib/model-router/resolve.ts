/**
 * Model selection resolution with precedence: runtime > agent > workspace >
 * operator (platform) default.
 *
 * Selection is kept separate from authorization. This module resolves a model
 * for a task; the caller is still responsible for checking the operator
 * allowlist and the provider's actual catalog. There are no hardcoded fallback
 * models — a missing selection surfaces a clear error.
 */
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { AppError, appErrors } from "@/lib/errors/app-error";
import { ERROR_CODES } from "@/lib/errors/error-codes";

export type TaskName =
  | "job_extraction"
  | "job_matching"
  | "cv_analysis"
  | "cv_tailoring"
  | "cover_letter"
  | "interview_prep"
  | "agent_general";

export interface ResolvedModelRequest {
  provider: string;
  modelId: string;
  providerAccountId: string | null;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  retryAttempts?: number;
  /** Models to try in order (first is the primary). */
  modelIds: string[];
}

/**
 * Resolve a model for (workspace, task, agent?, runtimeOverride?).
 * Precedence: runtime > agent task config > workspace task config > platform.
 */
export async function resolveModelForTask(input: {
  workspaceId: string;
  task: TaskName;
  agentId?: string | null;
  runtimeOverride?: { providerAccountId?: string | null; modelId?: string | null; fallbacks?: string[] };
}): Promise<ResolvedModelRequest> {
  const { workspaceId, task, agentId, runtimeOverride } = input;

  const [agentCfg, wsCfg, platformCfg] = await Promise.all([
    agentId
      ? prisma.agentTaskModelConfig.findFirst({ where: { agentId, task, enabled: true } })
      : Promise.resolve(null),
    prisma.workspaceTaskModelConfig.findFirst({ where: { workspaceId, task } }),
    prisma.platformTaskModelConfig.findFirst({ where: { task } }),
  ]);

  // Runtime override wins (per-call, not persisted as configuration).
  const runtime = runtimeOverride ?? null;
  if (runtime?.modelId) {
    const acct = runtime.providerAccountId
      ? await prisma.providerAccount.findFirst({ where: { id: runtime.providerAccountId, workspaceId } })
      : await pickAccountForModel(workspaceId, runtime.modelId);
    return {
      provider: acct?.provider ?? "openrouter",
      modelId: runtime.modelId,
      providerAccountId: acct?.id ?? null,
      temperature: acct?.temperature ?? undefined,
      maxOutputTokens: acct?.maxOutputTokens ?? undefined,
      timeoutMs: acct?.timeoutMs ?? undefined,
      retryAttempts: acct?.retryAttempts ?? undefined,
      modelIds: [runtime.modelId, ...(runtime.fallbacks ?? [])],
    };
  }

  const chosen = agentCfg ?? wsCfg ?? platformCfg;
  if (!chosen) {
    throw appErrors.validation(
      `No model is configured for the "${task}" task. Add one in Settings > AI providers.`
    );
  }

  const chosenAccountId =
    "providerAccountId" in chosen ? (chosen as { providerAccountId: string | null }).providerAccountId : null;
  const fallbacks =
    "fallbacks" in chosen
      ? (chosen as { fallbacks: string[] }).fallbacks
      : (chosen as { fallbackModelIds: string[] }).fallbackModelIds ?? [];

  const account = chosenAccountId
    ? await prisma.providerAccount.findFirst({ where: { id: chosenAccountId, workspaceId } })
    : await pickAccountForModel(workspaceId, chosen.modelId);

  if (!account) {
    throw new AppError({
      code: ERROR_CODES.INVALID_MODEL,
      message: "The configured AI provider could not be found.",
    });
  }

  return {
    provider: account.provider,
    modelId: chosen.modelId,
    providerAccountId: account.id,
    temperature: account.temperature ?? undefined,
    maxOutputTokens: account.maxOutputTokens ?? undefined,
    timeoutMs: account.timeoutMs ?? undefined,
    retryAttempts: account.retryAttempts ?? undefined,
    modelIds: [chosen.modelId, ...(fallbacks ?? [])],
  };
}

/** Find the provider account that owns a model id (common single-account case). */
async function pickAccountForModel(workspaceId: string, modelId: string) {
  const acct = await prisma.providerAccount.findFirst({
    where: { workspaceId, enabled: true, OR: [{ models: { some: { modelId } } }, { defaultModel: modelId }] },
    orderBy: { createdAt: "asc" },
  });
  if (acct) return acct;
  return prisma.providerAccount.findFirst({ where: { workspaceId, enabled: true }, orderBy: { createdAt: "asc" } });
}

/** Validate a selected model against an operator allowlist (authorization, not selection). */
export function checkModelAllowed(
  modelId: string,
  allowedModels: string[] | null | undefined
): { allowed: boolean; reason?: string } {
  if (!allowedModels || allowedModels.length === 0) {
    return { allowed: true };
  }
  if (allowedModels.includes(modelId)) return { allowed: true };
  return { allowed: false, reason: "That model is not on the configured allowlist." };
}

/** Resolve a workspace's default provider (enabled, first created). */
export async function getDefaultProvider(workspaceId: string) {
  return prisma.providerAccount.findFirst({
    where: { workspaceId, enabled: true },
    orderBy: { createdAt: "asc" },
  });
}