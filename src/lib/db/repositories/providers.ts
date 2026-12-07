// ---------------------------------------------------------------------------
// Provider accounts, model discovery cache, task configs & integrations
// ---------------------------------------------------------------------------
// Secrets are never read or returned from these functions except through an
// explicit `decrypt` performed by a caller that has already authorised the
// operation. List functions return only non-secret fields (including masked
// hints).
import "server-only";

import { prisma } from "@/lib/db/prisma";
import { toDbError } from "@/lib/db/errors";

export const SECRET_FIELDS = ["secretCiphertext", "secretHint", "secretUpdatedAt"] as const;

/** Non-secret view of a provider account (never includes ciphertext). */
export type ProviderAccountView = Omit<
  Awaited<ReturnType<typeof prisma.providerAccount.findFirst>>,
  (typeof SECRET_FIELDS)[number]
>;

export async function listProviderAccounts(workspaceId: string): Promise<ProviderAccountView[]> {
  try {
    const rows = await prisma.providerAccount.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "asc" },
    });
    return rows.map(({ secretCiphertext, secretHint, ...rest }) => ({
      ...rest,
      hasSecret: Boolean(secretCiphertext),
      maskedHint: secretHint ?? null,
    })) as ProviderAccountView[];
  } catch (error) {
    throw toDbError(error, { operation: "listProviderAccounts" });
  }
}

export async function getProviderAccount(workspaceId: string, id: string) {
  try {
    return await prisma.providerAccount.findFirst({ where: { id, workspaceId } });
  } catch (error) {
    throw toDbError(error, { operation: "getProviderAccount" });
  }
}

export async function upsertProviderAccount(input: {
  workspaceId: string;
  provider: string;
  name: string;
  baseUrl?: string | null;
  secret?: string | null;
  enabled?: boolean;
  defaultModel?: string | null;
  temperature?: number | null;
  maxOutputTokens?: number | null;
  timeoutMs?: number | null;
  retryAttempts?: number | null;
  seal?: (plaintext: string) => { ciphertext: string; hint: string };
}) {
  try {
    const data: Record<string, unknown> = {
      workspaceId: input.workspaceId,
      provider: input.provider,
      name: input.name,
      baseUrl: input.baseUrl ?? null,
      enabled: input.enabled ?? true,
      defaultModel: input.defaultModel ?? null,
      temperature: input.temperature ?? null,
      maxOutputTokens: input.maxOutputTokens ?? null,
      timeoutMs: input.timeoutMs ?? null,
      retryAttempts: input.retryAttempts ?? 2,
    };
    if (input.secret != null && input.seal) {
      const sealed = input.seal(input.secret);
      data.secretCiphertext = sealed.ciphertext;
      data.secretHint = sealed.hint;
      data.secretUpdatedAt = new Date();
    }
    const existing = await prisma.providerAccount.findFirst({
      where: { workspaceId: input.workspaceId, provider: input.provider },
    });
    if (existing) {
      return prisma.providerAccount.update({ where: { id: existing.id }, data: data as never });
    }
    return prisma.providerAccount.create({ data: data as never });
  } catch (error) {
    throw toDbError(error, { operation: "upsertProviderAccount" });
  }
}

export async function deleteProviderAccount(workspaceId: string, id: string) {
  try {
    await prisma.providerAccount.delete({ where: { id, workspaceId } });
  } catch (error) {
    throw toDbError(error, { operation: "deleteProviderAccount" });
  }
}

export async function replaceProviderModels(
  providerAccountId: string,
  models: Array<{ modelId: string; name?: string | null; inputPrice?: string | null; outputPrice?: string | null; contextLength?: number | null; modalities?: string[]; description?: string | null }>,
  selectedModelId?: string | null
) {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.providerModel.deleteMany({ where: { providerAccountId } });
      await tx.providerModel.createMany({
        data: models.map((m) => ({
          providerAccountId,
          modelId: m.modelId,
          name: m.name ?? null,
          description: m.description ?? null,
          inputPrice: m.inputPrice ?? null,
          outputPrice: m.outputPrice ?? null,
          contextLength: m.contextLength ?? null,
          modalities: (m.modalities ?? []) as object,
          isSelected: m.modelId === selectedModelId,
        })),
      });
    });
  } catch (error) {
    throw toDbError(error, { operation: "replaceProviderModels" });
  }
}

export async function listProviderModels(providerAccountId: string) {
  try {
    return await prisma.providerModel.findMany({
      where: { providerAccountId },
      orderBy: { isSelected: "desc" },
    });
  } catch (error) {
    throw toDbError(error, { operation: "listProviderModels" });
  }
}

export async function listWorkspaceTaskModels(workspaceId: string) {
  try {
    return await prisma.workspaceTaskModelConfig.findMany({ where: { workspaceId }, orderBy: { task: "asc" } });
  } catch (error) {
    throw toDbError(error, { operation: "listWorkspaceTaskModels" });
  }
}

export async function setWorkspaceTaskModel(input: {
  workspaceId: string;
  task: string;
  providerAccountId?: string | null;
  modelId: string;
  fallbacks?: string[];
}) {
  try {
    return await prisma.workspaceTaskModelConfig.upsert({
      where: { workspaceId_task: { workspaceId: input.workspaceId, task: input.task } },
      update: {
        providerAccountId: input.providerAccountId ?? null,
        modelId: input.modelId,
        fallbacks: input.fallbacks ?? [],
      },
      create: {
        workspaceId: input.workspaceId,
        task: input.task,
        providerAccountId: input.providerAccountId ?? null,
        modelId: input.modelId,
        fallbacks: input.fallbacks ?? [],
      },
    });
  } catch (error) {
    throw toDbError(error, { operation: "setWorkspaceTaskModel" });
  }
}

export async function listIntegrationConnections(workspaceId: string) {
  try {
    const rows = await prisma.integrationConnection.findMany({ where: { workspaceId }, orderBy: { createdAt: "asc" } });
    return rows.map(({ secretCiphertext, secretHint, ...rest }) => ({
      ...rest,
      hasSecret: Boolean(secretCiphertext),
      maskedHint: secretHint ?? null,
    }));
  } catch (error) {
    throw toDbError(error, { operation: "listIntegrationConnections" });
  }
}

export async function upsertIntegrationConnection(input: {
  workspaceId: string;
  providerType: string;
  name: string;
  endpoint?: string | null;
  config?: Record<string, unknown>;
  secret?: string | null;
  enabled?: boolean;
  requestLimit?: number;
  seal?: (plaintext: string) => { ciphertext: string; hint: string };
}) {
  try {
    const data: Record<string, unknown> = {
      workspaceId: input.workspaceId,
      providerType: input.providerType,
      name: input.name,
      endpoint: input.endpoint ?? null,
      config: (input.config ?? {}) as object,
      enabled: input.enabled ?? true,
      requestLimit: input.requestLimit ?? 50,
    };
    if (input.secret != null && input.seal) {
      const sealed = input.seal(input.secret);
      data.secretCiphertext = sealed.ciphertext;
      data.secretHint = sealed.hint;
    }
    const existing = await prisma.integrationConnection.findFirst({
      where: { workspaceId: input.workspaceId, providerType: input.providerType, name: input.name },
    });
    if (existing) {
      return prisma.integrationConnection.update({ where: { id: existing.id }, data: data as never });
    }
    return prisma.integrationConnection.create({ data: data as never });
  } catch (error) {
    throw toDbError(error, { operation: "upsertIntegrationConnection" });
  }
}

export async function deleteIntegrationConnection(workspaceId: string, id: string) {
  try {
    await prisma.integrationConnection.delete({ where: { id, workspaceId } });
  } catch (error) {
    throw toDbError(error, { operation: "deleteIntegrationConnection" });
  }
}

/** Record a sync/test outcome. Scoped by workspace: an id from another workspace updates nothing. */
export async function markConnectionSync(workspaceId: string, id: string, status: string, error?: string | null) {
  try {
    return await prisma.integrationConnection.updateMany({
      where: { id, workspaceId },
      data: { lastSyncAt: new Date(), lastSyncStatus: status, lastError: error ?? null },
    });
  } catch (error) {
    throw toDbError(error, { operation: "markConnectionSync" });
  }
}

/**
 * Returns the sealed secret (ciphertext + hint) for a connection owned by the workspace.
 * For server-side testing only — never exposed to clients.
 */
export async function getIntegrationConnectionSecret(
  workspaceId: string,
  connectionId: string
): Promise<{ secretCiphertext: string | null; secretHint: string | null } | null> {
  try {
    const row = await prisma.integrationConnection.findFirst({
      where: { id: connectionId, workspaceId },
      select: { secretCiphertext: true, secretHint: true },
    });
    if (!row) return null;
    return { secretCiphertext: row.secretCiphertext, secretHint: row.secretHint };
  } catch (error) {
    throw toDbError(error, { operation: "getIntegrationConnectionSecret" });
  }
}
