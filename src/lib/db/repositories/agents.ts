// ---------------------------------------------------------------------------
// Agent & model configuration repository
// ---------------------------------------------------------------------------
// Agents are workspace-scoped. Model configuration persists the two static
// layers (platform + agent); the runtime layer is captured per execution attempt
// by the execution repository in M2/M3. This module does NOT resolve precedence
// — it only stores/reads rows. Resolution is M2.
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";

export interface CreateAgentInput {
  workspaceId: string;
  name: string;
  instructions?: string;
  metadata?: Record<string, unknown>;
}

export async function createAgent(input: CreateAgentInput) {
  try {
    return await prisma.agent.create({
      data: {
        workspaceId: input.workspaceId,
        name: input.name,
        instructions: input.instructions ?? "",
        metadata: (input.metadata ?? {}) as object,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "createAgent" });
  }
}

export async function listAgentsByWorkspace(workspaceId: string) {
  try {
    return await prisma.agent.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
    });
  } catch (error) {
    throw toDbError(error, { operation: "listAgentsByWorkspace" });
  }
}

export async function setPlatformTaskModel(config: {
  task: string;
  modelId: string;
  fallbackModelIds?: string[];
}) {
  try {
    // Upsert on the unique task key so a platform default is idempotent.
    return await prisma.platformTaskModelConfig.upsert({
      where: { task: config.task },
      update: {
        modelId: config.modelId,
        fallbackModelIds: config.fallbackModelIds ?? [],
      },
      create: {
        task: config.task,
        modelId: config.modelId,
        fallbackModelIds: config.fallbackModelIds ?? [],
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "setPlatformTaskModel" });
  }
}

export async function listPlatformTaskModels() {
  try {
    return await prisma.platformTaskModelConfig.findMany({ orderBy: { task: "asc" } });
  } catch (error) {
    throw toDbError(error, { operation: "listPlatformTaskModels" });
  }
}

export async function setAgentTaskModel(config: {
  agentId: string;
  task: string;
  modelId: string;
  fallbackModelIds?: string[];
  enabled?: boolean;
}) {
  try {
    return await prisma.agentTaskModelConfig.upsert({
      where: { agentId_task: { agentId: config.agentId, task: config.task } },
      update: {
        modelId: config.modelId,
        fallbackModelIds: config.fallbackModelIds ?? [],
        enabled: config.enabled ?? true,
      },
      create: {
        agentId: config.agentId,
        task: config.task,
        modelId: config.modelId,
        fallbackModelIds: config.fallbackModelIds ?? [],
        enabled: config.enabled ?? true,
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "setAgentTaskModel" });
  }
}

export async function listAgentTaskModels(agentId: string) {
  try {
    return await prisma.agentTaskModelConfig.findMany({ where: { agentId }, orderBy: { task: "asc" } });
  } catch (error) {
    throw toDbError(error, { operation: "listAgentTaskModels" });
  }
}

export async function getAgent(workspaceId: string, id: string) {
  try {
    return await prisma.agent.findFirst({ where: { id, workspaceId } });
  } catch (error) {
    throw toDbError(error, { operation: "getAgent" });
  }
}

export async function updateAgent(
  workspaceId: string,
  id: string,
  patch: { name?: string; instructions?: string; status?: "ACTIVE" | "PAUSED" | "ARCHIVED" }
) {
  try {
    return await prisma.agent.update({
      where: { id, workspaceId },
      data: {
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.instructions !== undefined ? { instructions: patch.instructions } : {}),
        ...(patch.status !== undefined ? { status: patch.status } : {}),
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "updateAgent" });
  }
}